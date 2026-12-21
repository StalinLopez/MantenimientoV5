from flask import Blueprint

from comun.consulta_sap import consultar_tabla


bp = Blueprint("notificaciones", __name__)


# =====================================================
# NOTIFICACIONES (IW47)
# =====================================================
# Mismas columnas que carga iw47_Update.py en la tabla
# public."notificaciones"

COLUMNAS = [
    "orden",
    "notificacion",
    "contador",
    "operacion",
    "creado_el",
    "creado_por",
    "notificacion_final",
    "anulado",
    "confirmacion_cancelada",
    "estado_sistema",
    "status_usuario",
    "pto_trab_plan",
    "pto_trab_real",
    "clase_orden",
    "centro_plan",
    "grupo_planificacion",
    "ubicacion_tecnica",
    "equipo",
    "fecha_inicio_ejecucion",
    "hora_inicio_ejecucion",
    "fecha_fin_ejecucion",
    "hora_fin_ejecucion",
    "trabajo_real",
    "unidad_trab_real",
    "texto_notificacion",
    "fecha_contabilizacion",
    "modificado_por",
]

# Filtros exactos: /api/iw47/consultar?orden=valor
FILTROS = [
    "orden",
    "notificacion",
    "equipo",
    "ubicacion_tecnica",
    "clase_orden",
    "pto_trab_real",
    "creado_por",
    "estado_sistema",
]

# Columnas donde busca ?buscar=texto
BUSQUEDA = [
    "orden",
    "notificacion",
    "equipo",
    "ubicacion_tecnica",
    "texto_notificacion",
]


@bp.get("/api/iw47/consultar")
def consultar_iw47():

    return consultar_tabla(
        tabla="notificaciones",
        columnas=COLUMNAS,
        filtros=FILTROS,
        busqueda=BUSQUEDA,
        orden="fecha_contabilizacion DESC NULLS LAST",
        columna_fecha="fecha_contabilizacion",
    )
