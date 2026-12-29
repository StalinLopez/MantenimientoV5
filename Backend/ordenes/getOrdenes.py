from datetime import date, datetime
from zoneinfo import ZoneInfo
import os
import psycopg
from psycopg.rows import dict_row
from flask import Blueprint, jsonify, current_app, request

from metrologia.planes import SQL_ORDENES_PLAN_01, leer_fechas_excel

bp = Blueprint("ordenes", __name__)

ZONA = ZoneInfo('America/Guayaquil')

# Dias de tolerancia entre fecha planificada y fecha de ejecucion.
# Se puede cambiar por llamada: /api/ordenes/consultar?tolerancia=5
TOLERANCIA_DIAS = 3

# Codigos de status SAP (el campo trae varios separados por espacio).
EJECUTADAS = {'NOTI', 'CTEC', 'CERR'}   # trabajo terminado
CERRADAS = {'CTEC', 'CERR'}
EXCLUIDAS = {'PTBO', 'BORR'}            # AJUSTAR: borradas / canceladas en tu planta


# La tabla ordenes tiene orden UNIQUE: no hace falta DISTINCT ON.
# De notificaciones se agrega UNA fila por orden:
#   contab_final  = fecha de la notificacion FINAL (la que termina el trabajo)
#   contab_ultima = fecha de la ultima notificacion (parcial o final)
SQL = '''
WITH o AS (
    SELECT orden, status_sistema, puesto_trabajo_responsable, equipo,
           descripcion_equipo, texto_breve, fecha_planificada, fecha_fin_real,
           coste_total_plan, coste_total_real, plan_mant_prev, clase_orden,
           -- La carga de IW39 crea esta columna: si falta, queda en NULL
           to_jsonb(ordenes) ->> 'estado_instalacion' AS estado_instalacion
    FROM public.ordenes
    WHERE TRIM(orden) NOT IN ('', '0', '0.0', '-')
      AND (%s = FALSE OR plan_mant_prev IS NOT NULL)
), n AS (
    SELECT orden,
           MAX(fecha_contabilizacion) AS contab_ultima,
           MAX(fecha_contabilizacion) FILTER (
               WHERE UPPER(TRIM(COALESCE(notificacion_final, ''))) IN ('X','1','TRUE','SI','SÍ','S','Y')
           ) AS contab_final,
           (ARRAY_AGG(texto_notificacion
                      ORDER BY fecha_contabilizacion DESC NULLS LAST,
                               notificacion DESC NULLS LAST))[1] AS texto_notificacion
    FROM public.notificaciones
    WHERE orden IS NOT NULL
      AND TRIM(orden) NOT IN ('', '0', '0.0', '-')
      AND UPPER(TRIM(COALESCE(anulado, ''))) NOT IN ('X','1','TRUE','SI','SÍ','S','Y')
      AND UPPER(TRIM(COALESCE(confirmacion_cancelada, ''))) NOT IN ('X','1','TRUE','SI','SÍ','S','Y')
    GROUP BY orden
)
SELECT o.orden, o.status_sistema, o.puesto_trabajo_responsable, o.equipo,
       o.descripcion_equipo, o.texto_breve, o.fecha_planificada, o.fecha_fin_real,
       o.coste_total_plan, o.coste_total_real, o.plan_mant_prev, o.clase_orden,
       o.estado_instalacion,
       n.orden AS orden_iw47, n.contab_ultima, n.contab_final, n.texto_notificacion
FROM o LEFT JOIN n ON n.orden = o.orden
ORDER BY o.fecha_planificada DESC NULLS LAST, o.orden
'''


def a_fecha(valor):
    """Acepta date, datetime o texto AAAA-MM-DD (por si la columna es TEXT)."""
    if valor is None or valor == '':
        return None
    if isinstance(valor, datetime):
        return valor.date()
    if isinstance(valor, date):
        return valor
    return date.fromisoformat(str(valor)[:10])


def procesar(r, hoy, tolerancia):
    status = set((r['status_sistema'] or '').upper().split())

    # Ordenes borradas o canceladas no cuentan como programadas
    if status & EXCLUIDAS:
        return None

    fecha_plan = a_fecha(r['fecha_planificada'])
    contab_final = a_fecha(r['contab_final'])
    contab_ultima = a_fecha(r['contab_ultima'])

    # Fecha en que realmente se termino el trabajo
    fecha_fin = contab_final or a_fecha(r['fecha_fin_real'])

    ejecutada = bool(status & EJECUTADAS) or contab_final is not None

    # --- Estado de la orden ---
    if status & CERRADAS:
        estado = 'ORDEN CERRADA'
    elif ejecutada:
        estado = 'ORDEN NOTIFICADA'
    elif status:
        estado = 'ORDEN ABIERTA'
    else:
        estado = 'REVISAR'

    # --- Dias entre fecha planificada y fecha de ejecucion ---
    dias = (fecha_fin - fecha_plan).days if fecha_plan and fecha_fin else None

    # --- Estado de tiempo ---
    if ejecutada:
        if dias is None:
            tiempo = 'REVISAR'              # ejecutada pero sin alguna de las fechas
        elif dias <= tolerancia:            # incluye las ejecutadas antes de tiempo
            tiempo = 'DENTRO DE TIEMPO'
        else:
            tiempo = 'FUERA DE TIEMPO'
    elif fecha_plan and (hoy - fecha_plan).days > tolerancia:
        tiempo = 'VENCIDA'
    else:
        tiempo = 'POR NOTIFICAR'

    costo_plan = r['coste_total_plan']
    costo_real = r['coste_total_real']

    return dict(
        orden=r['orden'],
        planMantPrev=r['plan_mant_prev'] or '',
        claseOrden=r['clase_orden'] or '',
        estadoInstalacion=r['estado_instalacion'] or '',
        estadoOrden=estado,
        estadoTiempo=tiempo,
        statusSAP=r['status_sistema'] or '',
        responsable=r['puesto_trabajo_responsable'] or 'SIN RESPONSABLE',
        equipo=r['equipo'] or '',
        descripcionEquipo=r['descripcion_equipo'] or '',
        descripcion=r['texto_breve'] or '',
        fechaPlanilla=fecha_plan.isoformat() if fecha_plan else '',
        fechaContab=contab_ultima.isoformat() if contab_ultima else '',
        fechaFin=fecha_fin.isoformat() if fecha_fin else '',
        costoPlan=float(costo_plan) if costo_plan is not None else None,
        costoReal=float(costo_real) if costo_real is not None else None,
        textoNotificacion=r['texto_notificacion'] or '',
        dias=dias,
        notificacionFinal=contab_final is not None,
        existeIW47=r['orden_iw47'] is not None,
    )


@bp.get('/api/ordenes/consultar')
def consultar():
    try:
        tolerancia = request.args.get('tolerancia', default=TOLERANCIA_DIAS, type=int)
        # ?preventivo=1 -> solo ordenes con plan de mantenimiento preventivo
        solo_preventivo = request.args.get('preventivo', default=0, type=int) == 1

        with psycopg.connect(os.environ['DATABASE_URL'], row_factory=dict_row, connect_timeout=15) as conn:
            with conn.cursor() as cur:
                cur.execute(SQL, (solo_preventivo,))
                rows = cur.fetchall()

                # Las de metrologia van marcadas: WCM Preventivo no las cuenta
                metrologia, fechas_excel = set(), {}
                if solo_preventivo:
                    cur.execute(SQL_ORDENES_PLAN_01)
                    metrologia = {r['orden'] for r in cur.fetchall()}
                    fechas_excel = leer_fechas_excel(conn)

        hoy = datetime.now(ZONA).date()
        data = [x for x in (procesar(r, hoy, tolerancia) for r in rows) if x]
        if solo_preventivo:
            for x in data:
                en_excel = x['orden'] in fechas_excel
                x['metrologia'] = en_excel or x['orden'] in metrologia
                # Con que fecha la cuenta el modulo Metrologia. Vacia si no la cuenta
                x['fechaMetrologia'] = (fechas_excel[x['orden']] or x['fechaPlanilla']) if en_excel else ''

        contar = lambda t: sum(1 for x in data if x['estadoTiempo'] == t)
        dentro = contar('DENTRO DE TIEMPO')
        fuera = contar('FUERA DE TIEMPO')
        vencidas = contar('VENCIDA')
        base = dentro + fuera + vencidas

        resumen = dict(
            dentroDeTiempo=dentro,
            fueraDeTiempo=fuera,
            vencidas=vencidas,
            porNotificar=contar('POR NOTIFICAR'),
            revisar=contar('REVISAR'),
            # (dentro de tiempo) / (dentro + fuera + vencidas)
            cumplimiento=round(dentro * 100 / base, 1) if base else None,
            toleranciaDias=tolerancia,
        )

        return jsonify(
            ok=True,
            data=data,
            resumen=resumen,
            cantidadOrdenes=len(data),
            coincidenciasIW47=sum(x['existeIW47'] for x in data),
            lastUpdate=datetime.now(ZONA).isoformat(),
        )
    except Exception:
        current_app.logger.exception('Error consultando órdenes')
        return jsonify(ok=False, error='No se pudo consultar Neon. Revise la terminal de la API.'), 500