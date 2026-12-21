from flask import Blueprint

from comun.consulta_sap import consultar_tabla


bp = Blueprint("llamadas_plan", __name__)


# =====================================================
# LLAMADAS DEL PLAN (IP24)
# =====================================================
# Mismas columnas que carga ip24_Update.py en la tabla
# public."Llamadas_Plan_Mantenimiento"

COLUMNAS = [
    "mandante",
    "numero_posicion",
    "equipo",
    "creado_el",
    "modificado_el",
    "tipo_hoja_ruta",
    "grupo_hojas_ruta",
    "contador_grupo_hoja_ruta",
    "status",
    "puesto_trabajo_responsable",
    "clase_orden",
    "clase_actividad_pm",
    "ubicacion_tecnica",
    "centro_coste",
    "descripcion_ubicacion_tecnica",
    "descripcion_equipo",
    "posicion_mantenimiento",
    "plan_mantenimiento_preventivo",
    "estrategia",
    "texto_posicion_mantenimiento",
    "status_programacion_1",
    "numero_orden_entrada",
    "status_programacion_2",
    "orden",
]

# Filtros exactos: /api/ip24/consultar?plan_mantenimiento_preventivo=valor
FILTROS = [
    "plan_mantenimiento_preventivo",
    "posicion_mantenimiento",
    "orden",
    "equipo",
    "ubicacion_tecnica",
    "estrategia",
    "grupo_hojas_ruta",
    "puesto_trabajo_responsable",
    "clase_orden",
]

# Columnas donde busca ?buscar=texto
BUSQUEDA = [
    "plan_mantenimiento_preventivo",
    "posicion_mantenimiento",
    "orden",
    "equipo",
    "ubicacion_tecnica",
    "texto_posicion_mantenimiento",
]


@bp.get("/api/ip24/consultar")
def consultar_ip24():

    return consultar_tabla(
        tabla="Llamadas_Plan_Mantenimiento",
        columnas=COLUMNAS,
        filtros=FILTROS,
        busqueda=BUSQUEDA,
        orden="plan_mantenimiento_preventivo, posicion_mantenimiento, orden",
        columna_fecha="creado_el",
    )
