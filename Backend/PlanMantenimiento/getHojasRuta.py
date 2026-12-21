from flask import Blueprint

from comun.consulta_sap import consultar_tabla


bp = Blueprint("hojas_ruta", __name__)


# =====================================================
# HOJAS DE RUTA (IA09)
# =====================================================
# Mismas columnas que carga ia09_Update.py en la tabla
# public."ia09_hojas_ruta"

COLUMNAS = [
    "tipo_hoja_ruta",
    "grupo_hojas_ruta",
    "contador_grupo_hoja_ruta",
    "descripcion",
]

# Filtros exactos: /api/ia09/consultar?tipo_hoja_ruta=valor
FILTROS = [
    "tipo_hoja_ruta",
    "grupo_hojas_ruta",
    "contador_grupo_hoja_ruta",
]

# Columnas donde busca ?buscar=texto
BUSQUEDA = [
    "grupo_hojas_ruta",
    "descripcion",
]


@bp.get("/api/ia09/consultar")
def consultar_ia09():

    return consultar_tabla(
        tabla="ia09_hojas_ruta",
        columnas=COLUMNAS,
        filtros=FILTROS,
        busqueda=BUSQUEDA,
        orden="grupo_hojas_ruta, contador_grupo_hoja_ruta",
    )
