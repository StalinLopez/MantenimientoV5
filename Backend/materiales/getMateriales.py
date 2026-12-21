from flask import Blueprint

from comun.consulta_sap import consultar_tabla


bp = Blueprint("materiales", __name__)


# =====================================================
# MATERIALES (MM60)
# =====================================================
# Mismas columnas que carga mm60_Update.py en la tabla
# public."mm60_materiales"

COLUMNAS = [
    "material",
    "centro",
    "clase_valoracion",
    "texto_breve_material",
    "ultima_modificacion",
    "tipo_material",
    "grupo_articulos",
    "unidad_medida_base",
    "grupo_compras",
    "indicador_abc",
    "caracteristica_planificacion",
    "categoria_valoracion",
    "control_precios",
    "precio",
    "moneda",
    "cantidad_base",
    "creado_por",
]

# Filtros exactos: /api/mm60/consultar?material=valor
FILTROS = [
    "material",
    "centro",
    "tipo_material",
    "grupo_articulos",
    "grupo_compras",
    "indicador_abc",
]

# Columnas donde busca ?buscar=texto
BUSQUEDA = [
    "material",
    "texto_breve_material",
]


@bp.get("/api/mm60/consultar")
def consultar_mm60():

    return consultar_tabla(
        tabla="mm60_materiales",
        columnas=COLUMNAS,
        filtros=FILTROS,
        busqueda=BUSQUEDA,
        orden="material, centro",
        columna_fecha="ultima_modificacion",
    )
