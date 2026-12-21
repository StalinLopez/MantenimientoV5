from flask import Blueprint

from comun.consulta_sap import consultar_tabla


bp = Blueprint("movimientos", __name__)


# =====================================================
# MOVIMIENTOS DE MATERIALES (MB51)
# =====================================================
# Mismas columnas que carga mb51_Update.py en la tabla
# public."mb51_movimientos"

COLUMNAS = [
    "material",
    "almacen",
    "centro_coste",
    "centro",
    "clase_valoracion",
    "cuenta_mayor",
    "documento_material",
    "hora_entrada",
    "orden",
    "nombre_usuario",
    "texto_breve_material",
    "texto_cabecera_documento",
    "cantidad",
    "fecha_documento",
    "fecha_contabilizacion",
    "importe_moneda_local",
]

# Filtros exactos: /api/mb51/consultar?material=valor
FILTROS = [
    "material",
    "orden",
    "almacen",
    "centro",
    "documento_material",
    "nombre_usuario",
]

# Columnas donde busca ?buscar=texto
BUSQUEDA = [
    "material",
    "orden",
    "documento_material",
    "texto_breve_material",
    "texto_cabecera_documento",
]


@bp.get("/api/mb51/consultar")
def consultar_mb51():

    return consultar_tabla(
        tabla="mb51_movimientos",
        columnas=COLUMNAS,
        filtros=FILTROS,
        busqueda=BUSQUEDA,
        orden="fecha_contabilizacion DESC NULLS LAST, hora_entrada DESC NULLS LAST",
        columna_fecha="fecha_contabilizacion",
    )
