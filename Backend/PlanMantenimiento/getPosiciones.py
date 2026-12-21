from flask import Blueprint

from comun.consulta_sap import consultar_tabla


bp = Blueprint("posiciones_plan", __name__)


# =====================================================
# POSICIONES DEL PLAN (IP18)
# =====================================================
# Mismas columnas que carga ip18_Update.py en la tabla
# public."Pos_Plan_Mantenimiento"

COLUMNAS = [
    "centro_coste",
    "centro_emplazamiento",
    "centro_planificacion",
    "clase_actividad_pm",
    "clase_orden",
    "creado_el",
    "ubicacion_tecnica",
    "descripcion",
    "texto_posicion_mantenimiento",
    "equipo",
    "estrategia",
    "tipo_hoja_ruta",
    "grupo_hojas_ruta",
    "contador_grupo_hoja_ruta",
    "grupo_planificacion",
    "numero_posicion",
    "plan_mantenimiento_preventivo",
    "posicion_mantenimiento",
    "puesto_trabajo_responsable",
    "tipo_plan_mantenimiento",
    "ultima_orden",
]

# Filtros exactos: /api/ip18/consultar?plan_mantenimiento_preventivo=valor
FILTROS = [
    "plan_mantenimiento_preventivo",
    "posicion_mantenimiento",
    "equipo",
    "ubicacion_tecnica",
    "estrategia",
    "grupo_hojas_ruta",
    "puesto_trabajo_responsable",
    "clase_orden",
    "ultima_orden",
]

# Columnas donde busca ?buscar=texto
BUSQUEDA = [
    "plan_mantenimiento_preventivo",
    "posicion_mantenimiento",
    "texto_posicion_mantenimiento",
    "descripcion",
    "equipo",
    "ubicacion_tecnica",
]


@bp.get("/api/ip18/consultar")
def consultar_ip18():

    return consultar_tabla(
        tabla="Pos_Plan_Mantenimiento",
        columnas=COLUMNAS,
        filtros=FILTROS,
        busqueda=BUSQUEDA,
        orden="plan_mantenimiento_preventivo, posicion_mantenimiento",
        # Esta tabla no guarda la fecha de carga
        columna_actualizacion=None,
    )
