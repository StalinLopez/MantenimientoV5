import re

import psycopg


# =====================================================
# QUE ORDENES SON DE METROLOGIA
# =====================================================
# El modulo Metrologia usa unicamente las ordenes del plan semanal del Excel.
# WCM Preventivo no cuenta esas ni las PLAN 01xx, que son de metrologia aunque
# sean de otro año y por eso no esten en el Excel:
#   PLAN 0101 -METROLOGIA TANQUE 3000LTS
#   PLAN 0141 - METROLOGIA CALDEROS
# PLAN 01xx se busca en el texto breve de la orden y en el de su posicion del
# plan (IP18).

ES_PLAN_01 = r"{} ~* '\mPLAN[^A-Z0-9]*01[0-9]{{2}}(?![0-9])'"

TEXTO_POSICION = "CONCAT_WS(' ', texto_posicion_mantenimiento, descripcion)"

# Solo las que tienen plan de mantenimiento
SQL_ORDENES_PLAN_01 = f"""
WITH posiciones AS MATERIALIZED (
    SELECT DISTINCT plan_mantenimiento_preventivo::text AS plan,
           COALESCE(equipo::text, '') AS equipo
    FROM public."Pos_Plan_Mantenimiento"
    WHERE plan_mantenimiento_preventivo IS NOT NULL
      AND {ES_PLAN_01.format(TEXTO_POSICION)}
)
SELECT o.orden
FROM public.ordenes o
WHERE o.plan_mant_prev IS NOT NULL
  AND ({ES_PLAN_01.format("COALESCE(o.texto_breve, '')")}
       -- Posicion sin equipo: vale para todo el plan
       OR o.plan_mant_prev::text IN (SELECT plan FROM posiciones WHERE equipo = '')
       OR (o.plan_mant_prev::text, COALESCE(o.equipo::text, '')) IN (SELECT plan, equipo FROM posiciones))
"""


def separar_ordenes(texto):
    """Órdenes de una celda del Excel. Puede traer varias: 800222156 / 800226823"""

    return list(dict.fromkeys(re.findall(r"\d{6,}", texto or "")))


def leer_fechas_excel(conexion):
    """Fecha de Calibración de cada OT en el Excel: cuando debía realizarse."""

    try:
        filas = conexion.execute(
            """
            SELECT orden, COALESCE(MIN(fecha_calibracion)::text, '') AS fecha
            FROM public.plan_calibracion
            WHERE orden IS NOT NULL
            GROUP BY orden
            """
        ).fetchall()
    except psycopg.errors.UndefinedTable:
        conexion.rollback()   # el Excel todavia no se ha cargado
        return {}

    # Una orden puede estar sola en una celda y con otra en otra: vale la primera fecha
    fechas = {}
    for f in filas:
        for orden in separar_ordenes(f["orden"]):
            fechas[orden] = min(filter(None, (fechas.get(orden), f["fecha"])), default="")
    return fechas
