from datetime import datetime
from zoneinfo import ZoneInfo
import os
import psycopg
from psycopg.rows import dict_row
from flask import Blueprint, jsonify, current_app

bp = Blueprint("ordenes", __name__)


SQL = '''
WITH o AS (
 SELECT DISTINCT ON (orden) * FROM public.ordenes
 WHERE orden IS NOT NULL AND TRIM(orden) NOT IN ('', '0', '0.0', '-')
 ORDER BY orden, fecha_actualizacion DESC NULLS LAST, fecha_modificacion DESC NULLS LAST, status_sistema, texto_breve
), n AS (
 SELECT DISTINCT ON (orden) orden, fecha_contabilizacion, texto_notificacion
 FROM public.notificaciones
 WHERE orden IS NOT NULL AND TRIM(orden) NOT IN ('', '0', '0.0', '-')
 AND UPPER(TRIM(COALESCE(anulado, ''))) NOT IN ('X','1','TRUE','SI','SÍ','S','Y')
 AND UPPER(TRIM(COALESCE(confirmacion_cancelada, ''))) NOT IN ('X','1','TRUE','SI','SÍ','S','Y')
 ORDER BY orden, fecha_contabilizacion DESC NULLS LAST, fecha_fin_ejecucion DESC NULLS LAST,
 hora_fin_ejecucion DESC NULLS LAST, notificacion DESC NULLS LAST, texto_notificacion DESC NULLS LAST
)
SELECT o.orden, o.status_sistema, o.puesto_trabajo_responsable, o.equipo,
 o.descripcion_equipo, o.texto_breve, o.fecha_planificada, o.coste_total_plan,
 o.coste_total_real, o.fecha_actualizacion, n.orden AS orden_iw47,
 n.fecha_contabilizacion, n.texto_notificacion
FROM o LEFT JOIN n ON n.orden = o.orden
ORDER BY o.fecha_planificada DESC NULLS LAST, o.orden
'''

def procesar(r):
    # --- Estado de la orden ---
    status = (r['status_sistema'] or '').upper()

    if 'CTEC' in status:
        estado = 'ORDEN CERRADA'
    elif status.strip():
        estado = 'ORDEN ABIERTA'
    else:
        estado = 'REVISAR'

    # --- Días entre fecha planificada y contabilización ---
    fecha = r['fecha_planificada']
    contab = r['fecha_contabilizacion']
    dias = (contab - fecha).days if fecha and contab else None

    # --- Estado de tiempo ---
    if not contab:
        tiempo = 'POR NOTIFICAR'
    elif dias is None or dias < 0:
        tiempo = 'REVISAR'
    elif dias <= 3:
        tiempo = 'DENTRO DE TIEMPO'
    else:
        tiempo = 'FUERA DE TIEMPO'

    # --- Costos ---
    costo_plan = r['coste_total_plan']
    costo_real = r['coste_total_real']

    return dict(
        orden=r['orden'],
        estadoOrden=estado,
        estadoTiempo=tiempo,
        statusSAP=r['status_sistema'] or '',
        responsable=r['puesto_trabajo_responsable'] or 'SIN RESPONSABLE',
        equipo=r['equipo'] or '',
        descripcionEquipo=r['descripcion_equipo'] or '',
        descripcion=r['texto_breve'] or '',
        fechaPlanilla=fecha.isoformat() if fecha else '',
        fechaContab=contab.isoformat() if contab else '',
        costoPlan=float(costo_plan) if costo_plan is not None else None,
        costoReal=float(costo_real) if costo_real is not None else None,
        textoNotificacion=r['texto_notificacion'] or '',
        dias=dias,
        existeIW47=r['orden_iw47'] is not None,
    )

@bp.get('/api/ordenes/consultar')
def consultar():
    try:
        with psycopg.connect(os.environ['DATABASE_URL'], row_factory=dict_row, connect_timeout=15) as conn:
            with conn.cursor() as cur:
                cur.execute(SQL)
                rows = cur.fetchall()
        data = [procesar(r) for r in rows]
        return jsonify(ok=True, data=data, cantidadOrdenes=len(data), coincidenciasIW47=sum(x['existeIW47'] for x in data), lastUpdate=datetime.now(ZoneInfo('America/Guayaquil')).isoformat())
    except Exception:
        current_app.logger.exception('Error consultando órdenes')
        return jsonify(ok=False, error='No se pudo consultar Neon. Revise la terminal de la API.'), 500
