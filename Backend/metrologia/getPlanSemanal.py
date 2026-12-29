from flask import Blueprint, jsonify
import psycopg

from metrologia.planes import separar_ordenes
from wcmPreventivo.getRevisiones import conectar, proteger


bp = Blueprint("plan_semanal_calibracion", __name__)


# =====================================================
# PLAN SEMANAL DE CALIBRACION (EXCEL)
# =====================================================
# La tabla plan_calibracion es una copia del Excel AvancePlanSemanal. La crea
# y la llena el programa local que lo lee. "realizado" es lo marcado en el
# Excel (Realizados / No realizados): no se recalcula con SAP.

SQL_PLAN = """
SELECT anio, semana, dia, orden, plan, item, area, maquina, codigo, tipo,
       frecuencia_meses::float AS frecuencia, realizado, observacion,
       COALESCE(fecha_calibracion::text, '') AS fecha,
       COALESCE(proxima_calibracion::text, '') AS proxima,
       fecha_actualizacion
FROM public.plan_calibracion
ORDER BY anio, semana, fila
"""


@bp.get("/api/metrologia/plan-semanal")
@proteger
def consultar_plan_semanal():

    with conectar() as conexion, conexion.cursor() as cursor:
        try:
            filas = cursor.execute(SQL_PLAN).fetchall()
        except psycopg.errors.UndefinedTable:
            filas = []   # el Excel todavia no se ha cargado

    # "orden" queda como esta escrita en el Excel
    for f in filas:
        f["ordenes"] = separar_ordenes(f["orden"])

    cargas = [f.pop("fecha_actualizacion") for f in filas]

    return jsonify(
        ok=True,
        data=filas,
        actualizado=max(cargas).isoformat() if cargas else None,
    )
