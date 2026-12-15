from datetime import date, datetime
from pathlib import Path
from zoneinfo import ZoneInfo
import calendar
import os
import re

import psycopg
from psycopg.rows import dict_row
from flask import Blueprint, jsonify, current_app, request, send_from_directory


bp = Blueprint("cumplimiento_plan", __name__)


# =====================================================
# 1. CONFIGURACION
# =====================================================
# El .env se carga una sola vez en Backend/app.py

BASE = Path(__file__).resolve().parent

# Carpeta donde guardas cumplimiento.html (Backend/sitio)
SITIO = BASE.parent / "sitio"

ZONA = ZoneInfo("America/Guayaquil")

# Dias de tolerancia entre la fecha planificada y la ejecucion.
# Se puede cambiar por llamada: ?tolerancia=5
TOLERANCIA_DIAS = 3

# Codigos de status SAP (el campo trae varios, separados por espacio)
EJECUTADAS = {"NOTI", "CTEC", "CERR"}   # trabajo terminado
CERRADAS = {"CTEC", "CERR"}
EXCLUIDAS = {"PTBO", "BORR"}            # AJUSTAR: borradas / canceladas en tu planta

# Valores que SAP marca como "si" en indicadores (Notific.final, Anulado...)
MARCADO = {"X", "1", "TRUE", "SI", "SÍ", "S", "Y"}


# =====================================================
# 2. CONSULTAS
# =====================================================
# Una fila por posicion del plan (IP18) + su orden (IW39) + resumen
# de notificaciones (IW47). Las posiciones sin orden en el periodo
# se conservan (LEFT JOIN): son las que estan sin programar.

SQL_CUMPLIMIENTO = """
WITH o AS (
    SELECT orden, status_sistema, puesto_trabajo_responsable, equipo,
           descripcion_equipo, ubicacion_tecnica, plan_mant_prev, clase_orden,
           fecha_fin_real,
           COALESCE(fecha_planificada, fecha_inicio_extrema) AS fecha_plan
    FROM public.ordenes
    WHERE plan_mant_prev IS NOT NULL
), n AS (
    SELECT orden,
           COUNT(*) AS cantidad_notificaciones,
           MAX(fecha_contabilizacion) FILTER (
               WHERE UPPER(TRIM(COALESCE(notificacion_final, ''))) IN ('X','1','TRUE','SI','SÍ','S','Y')
           ) AS fecha_notificacion_final,
           (ARRAY_AGG(notificacion   ORDER BY fecha_contabilizacion DESC NULLS LAST, notificacion DESC NULLS LAST))[1] AS codigo_notificacion,
           (ARRAY_AGG(estado_sistema ORDER BY fecha_contabilizacion DESC NULLS LAST, notificacion DESC NULLS LAST))[1] AS estado_notificacion
    FROM public.notificaciones
    WHERE orden IS NOT NULL
      AND UPPER(TRIM(COALESCE(anulado, '')))                NOT IN ('X','1','TRUE','SI','SÍ','S','Y')
      AND UPPER(TRIM(COALESCE(confirmacion_cancelada, ''))) NOT IN ('X','1','TRUE','SI','SÍ','S','Y')
    GROUP BY orden
)
SELECT
    pos.plan_mantenimiento_preventivo     AS plan,
    pos.posicion_mantenimiento            AS posicion,
    pos.descripcion                       AS linea,
    pos.texto_posicion_mantenimiento      AS desc_mantenimiento,
    COALESCE(o.equipo, pos.equipo)        AS equipo,
    o.descripcion_equipo,
    o.orden,
    o.puesto_trabajo_responsable          AS responsable,
    o.clase_orden,
    o.status_sistema,
    o.fecha_plan,
    o.fecha_fin_real,
    n.codigo_notificacion,
    n.estado_notificacion,
    n.cantidad_notificaciones,
    n.fecha_notificacion_final
FROM public."Pos_Plan_Mantenimiento" pos
LEFT JOIN o
    ON o.plan_mant_prev = pos.plan_mantenimiento_preventivo
   AND (
        o.equipo = pos.equipo
        OR (pos.equipo IS NULL AND o.ubicacion_tecnica = pos.ubicacion_tecnica)
   )
   AND o.fecha_plan BETWEEN %(desde)s AND %(hasta)s
LEFT JOIN n
    ON n.orden = o.orden
ORDER BY pos.plan_mantenimiento_preventivo, pos.posicion_mantenimiento,
         o.fecha_plan, o.orden
"""

# La busqueda ignora ceros a la izquierda
SQL_ORDEN = """
SELECT *
FROM public.ordenes
WHERE LTRIM(TRIM(orden), '0') = LTRIM(%(orden)s, '0')
LIMIT 1
"""

SQL_NOTIFICACIONES = """
SELECT notificacion, estado_sistema, fecha_contabilizacion,
       fecha_fin_ejecucion, hora_fin_ejecucion, texto_notificacion,
       grado_realizacion, notificacion_final, anulado,
       confirmacion_cancelada, operacion, suboperacion, creado_por,
       trabajo_real
FROM public.notificaciones
WHERE LTRIM(TRIM(orden), '0') = LTRIM(%(orden)s, '0')
ORDER BY fecha_contabilizacion NULLS LAST, notificacion
"""

SQL_POSICIONES = """
SELECT posicion_mantenimiento, texto_posicion_mantenimiento,
       descripcion, equipo
FROM public."Pos_Plan_Mantenimiento"
WHERE plan_mantenimiento_preventivo = %(plan)s
ORDER BY posicion_mantenimiento
"""


# =====================================================
# 3. UTILIDADES
# =====================================================

def conectar():
    return psycopg.connect(
        os.environ["DATABASE_URL"],
        row_factory=dict_row,
        connect_timeout=15
    )


def a_fecha(valor):
    """Acepta date, datetime o texto AAAA-MM-DD (por si la columna es TEXT)."""
    if valor is None or valor == "":
        return None
    if isinstance(valor, datetime):
        return valor.date()
    if isinstance(valor, date):
        return valor
    try:
        return date.fromisoformat(str(valor)[:10])
    except ValueError:
        return None


def iso(fecha):
    return fecha.isoformat() if fecha else ""


def marcado(valor):
    return str(valor or "").strip().upper() in MARCADO


def numero(valor):
    return float(valor) if valor is not None else None


def parametro_fecha(nombre, defecto):
    return a_fecha(request.args.get(nombre)) or defecto


def evaluar(status_sistema, fecha_plan, contab_final, fecha_fin_real, hoy, tolerancia):
    """Estado de la orden y de su cumplimiento en el tiempo."""

    status = set((status_sistema or "").upper().split())

    # Ordenes borradas o canceladas no cuentan como programadas
    if status & EXCLUIDAS:
        return dict(
            estadoOrden="EXCLUIDA", estadoTiempo="EXCLUIDA",
            dias=None, fechaFin=None
        )

    # Fecha en que realmente se termino el trabajo
    fecha_fin = contab_final or fecha_fin_real

    ejecutada = bool(status & EJECUTADAS) or contab_final is not None

    if status & CERRADAS:
        estado = "ORDEN CERRADA"
    elif ejecutada:
        estado = "ORDEN NOTIFICADA"
    elif status:
        estado = "ORDEN ABIERTA"
    else:
        estado = "REVISAR"

    dias = (fecha_fin - fecha_plan).days if fecha_plan and fecha_fin else None

    if ejecutada:
        if dias is None:
            tiempo = "REVISAR"               # ejecutada pero falta alguna fecha
        elif dias <= tolerancia:             # incluye las ejecutadas antes de tiempo
            tiempo = "DENTRO DE TIEMPO"
        else:
            tiempo = "FUERA DE TIEMPO"
    elif fecha_plan and (hoy - fecha_plan).days > tolerancia:
        tiempo = "VENCIDA"
    else:
        tiempo = "POR NOTIFICAR"

    return dict(
        estadoOrden=estado, estadoTiempo=tiempo,
        dias=dias, fechaFin=fecha_fin
    )


def fila(r, hoy, tolerancia):
    base = dict(
        plan=r["plan"] or "",
        posicion=r["posicion"] or "",
        linea=r["linea"] or "",
        descMantenimiento=r["desc_mantenimiento"] or "",
        equipo=r["equipo"] or "",
        descEquipo=r["descripcion_equipo"] or "",
        orden=r["orden"] or "",
        responsable=r["responsable"] or "",
        claseOrden=r["clase_orden"] or "",
        statusSAP=r["status_sistema"] or "",
        notificacion=r["codigo_notificacion"] or "",
        estadoNotif=r["estado_notificacion"] or "",
        cantNotif=r["cantidad_notificaciones"] or 0,
    )

    # Posicion del plan que no tiene orden en el periodo
    if r["orden"] is None:
        base.update(
            estadoOrden="", estadoTiempo="SIN ORDEN",
            fechaPlan="", fechaFin="", dias=None, notifFinal=False
        )
        return base

    fecha_plan = a_fecha(r["fecha_plan"])
    contab_final = a_fecha(r["fecha_notificacion_final"])

    e = evaluar(
        r["status_sistema"], fecha_plan, contab_final,
        a_fecha(r["fecha_fin_real"]), hoy, tolerancia
    )

    base.update(
        responsable=r["responsable"] or "SIN RESPONSABLE",
        estadoOrden=e["estadoOrden"],
        estadoTiempo=e["estadoTiempo"],
        fechaPlan=iso(fecha_plan),
        fechaFin=iso(e["fechaFin"]),
        dias=e["dias"],
        notifFinal=contab_final is not None,
    )
    return base


# =====================================================
# 4. PAGINA
# =====================================================

@bp.get("/cumplimiento")
def pagina_cumplimiento():
    return send_from_directory(SITIO, "cumplimiento.html")


# =====================================================
# 5. API: DATOS DEL DASHBOARD
# =====================================================

@bp.get("/api/cumplimiento/consultar")
def consultar_cumplimiento():
    try:
        zona_hoy = datetime.now(ZONA).date()

        # Por defecto: el mes actual
        primero = zona_hoy.replace(day=1)
        ultimo = zona_hoy.replace(
            day=calendar.monthrange(zona_hoy.year, zona_hoy.month)[1]
        )

        desde = parametro_fecha("desde", primero)
        hasta = parametro_fecha("hasta", ultimo)

        if desde > hasta:
            desde, hasta = hasta, desde

        tolerancia = request.args.get(
            "tolerancia", default=TOLERANCIA_DIAS, type=int
        )

        with conectar() as conn:
            with conn.cursor() as cur:
                cur.execute(SQL_CUMPLIMIENTO, {"desde": desde, "hasta": hasta})
                rows = cur.fetchall()

        data = [fila(r, zona_hoy, tolerancia) for r in rows]

        return jsonify(
            ok=True,
            data=data,
            periodo=dict(desde=iso(desde), hasta=iso(hasta)),
            tolerancia=tolerancia,
            lastUpdate=datetime.now(ZONA).isoformat(),
        )

    except Exception:
        current_app.logger.exception("Error consultando cumplimiento del plan")

        return jsonify(
            ok=False,
            error="No se pudo consultar Neon. Revise la terminal de la API."
        ), 500


# =====================================================
# 6. API: BUSCAR UNA ORDEN
# =====================================================

@bp.get("/api/cumplimiento/orden/<numero_orden>")
def buscar_orden(numero_orden):

    numero_orden = numero_orden.strip()

    if not re.fullmatch(r"\d{1,20}", numero_orden):
        return jsonify(
            ok=False,
            error="Escriba solo el número de la orden (dígitos)."
        ), 400

    try:
        hoy = datetime.now(ZONA).date()

        tolerancia = request.args.get(
            "tolerancia", default=TOLERANCIA_DIAS, type=int
        )

        with conectar() as conn:
            with conn.cursor() as cur:

                cur.execute(SQL_ORDEN, {"orden": numero_orden})
                o = cur.fetchone()

                if not o:
                    return jsonify(
                        ok=True, encontrada=False, numero=numero_orden
                    )

                cur.execute(SQL_NOTIFICACIONES, {"orden": numero_orden})
                notifs = cur.fetchall()

                posiciones = []

                if o["plan_mant_prev"]:
                    cur.execute(
                        SQL_POSICIONES, {"plan": o["plan_mant_prev"]}
                    )
                    posiciones = cur.fetchall()

        validas = [
            n for n in notifs
            if not marcado(n["anulado"])
            and not marcado(n["confirmacion_cancelada"])
        ]

        finales = [
            a_fecha(n["fecha_contabilizacion"])
            for n in validas
            if marcado(n["notificacion_final"])
            and a_fecha(n["fecha_contabilizacion"])
        ]

        contab_final = max(finales) if finales else None

        fecha_plan = (
            a_fecha(o["fecha_planificada"])
            or a_fecha(o["fecha_inicio_extrema"])
        )

        e = evaluar(
            o["status_sistema"], fecha_plan, contab_final,
            a_fecha(o["fecha_fin_real"]), hoy, tolerancia
        )

        orden = dict(
            orden=o["orden"],
            planMantPrev=o["plan_mant_prev"] or "",
            linea=o["desc_ubicacion_tecnica"] or "",
            ubicacionTecnica=o["ubicacion_tecnica"] or "",
            equipo=o["equipo"] or "",
            descEquipo=o["descripcion_equipo"] or "",
            textoBreve=o["texto_breve"] or "",
            responsable=o["puesto_trabajo_responsable"] or "SIN RESPONSABLE",
            claseOrden=o["clase_orden"] or "",
            prioridad=o["prioridad"] or "",
            statusSAP=o["status_sistema"] or "",
            fechaPlan=iso(fecha_plan),
            fechaInicioReal=iso(a_fecha(o["fecha_inicio_real"])),
            fechaFinReal=iso(a_fecha(o["fecha_fin_real"])),
            fechaFin=iso(e["fechaFin"]),
            dias=e["dias"],
            costoPlan=numero(o["coste_total_plan"]),
            costoReal=numero(o["coste_total_real"]),
            estadoOrden=e["estadoOrden"],
            estadoTiempo=e["estadoTiempo"],
        )

        return jsonify(
            ok=True,
            encontrada=True,
            orden=orden,
            posiciones=[
                dict(
                    posicion=p["posicion_mantenimiento"] or "",
                    texto=p["texto_posicion_mantenimiento"] or "",
                    linea=p["descripcion"] or "",
                    equipo=p["equipo"] or "",
                )
                for p in posiciones
            ],
            notificaciones=[
                dict(
                    notificacion=n["notificacion"] or "",
                    estado=n["estado_sistema"] or "",
                    fechaContab=iso(a_fecha(n["fecha_contabilizacion"])),
                    fechaFinEjec=iso(a_fecha(n["fecha_fin_ejecucion"])),
                    horaFinEjec=str(n["hora_fin_ejecucion"] or ""),
                    texto=n["texto_notificacion"] or "",
                    grado=n["grado_realizacion"] or "",
                    final=marcado(n["notificacion_final"]),
                    anulada=(
                        marcado(n["anulado"])
                        or marcado(n["confirmacion_cancelada"])
                    ),
                    operacion=n["operacion"] or "",
                    suboperacion=n["suboperacion"] or "",
                    creadoPor=n["creado_por"] or "",
                    trabajoReal=n["trabajo_real"] or "",
                )
                for n in notifs
            ],
        )

    except Exception:
        current_app.logger.exception("Error buscando la orden")

        return jsonify(
            ok=False,
            error="No se pudo consultar Neon. Revise la terminal de la API."
        ), 500