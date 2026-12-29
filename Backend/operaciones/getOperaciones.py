import os
import re
import unicodedata

import psycopg
from psycopg import sql
from flask import Blueprint, jsonify, current_app, request


bp = Blueprint("operaciones", __name__)


# =====================================================
# ACTIVIDADES DE LAS ORDENES (IW49N)
# =====================================================
# La tabla la crea iw49n_Update.py segun los encabezados del Excel:
# una columna que siempre llego vacia no existe y se lee como NULL.
# La misma operacion puede repetirse en una orden (suboperaciones):
# cada fila es una actividad.

TABLA = "iw49n_operaciones"

COLUMNAS = {
    "orden": "orden",
    "operacion": "operacion",
    "descripcion": "txt_brv_oper",
    "puesto": "pto_tbjo_op",
    "duracion": "duracion_normal",
    "unidad": "un_dur_normal",
}

# Cuantas horas vale cada unidad de medida de SAP.
# Los dias se suman aparte: cuantas horas valen depende de para que se usen.
HORAS_POR_UNIDAD = {
    "H": 1, "HR": 1, "HRA": 1, "STD": 1,
    "MIN": 1 / 60,
    "S": 1 / 3600, "SEG": 1 / 3600,
}

UNIDADES_DIA = {"D", "DIA", "DIAS"}


class SinOperaciones(Exception):
    pass


def a_numero(valor):
    """La duracion puede llegar como numero o como texto SAP: 1.250,5"""

    if valor is None:
        return 0.0

    texto = str(valor).strip()

    if "," in texto:
        texto = texto.replace(".", "").replace(",", ".")

    return float(texto or 0)


def normalizar_unidad(unidad):
    """Mayusculas y sin tildes: "Día" -> "DIA" """

    texto = unicodedata.normalize("NFD", (unidad or "").strip().upper())

    return "".join(c for c in texto if not unicodedata.combining(c))


def a_horas(duracion, unidad):
    """Horas de la actividad, o None si esta en dias o sin unidad conocida."""

    if duracion == 0:
        return 0.0

    factor = HORAS_POR_UNIDAD.get(normalizar_unidad(unidad))

    return None if factor is None else duracion * factor


def leer_actividades(orden=None):
    """Actividades de una orden, o de todas, en el orden del Excel."""

    with psycopg.connect(
        os.environ["DATABASE_URL"], connect_timeout=15
    ) as conexion, conexion.cursor() as cursor:

        cursor.execute(
            """
            SELECT column_name FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = %s
            """,
            (TABLA,)
        )
        existentes = {fila[0] for fila in cursor.fetchall()}

        if COLUMNAS["duracion"] not in existentes:
            raise SinOperaciones

        cursor.execute(
            sql.SQL("SELECT {} FROM {} {} ORDER BY id").format(
                sql.SQL(", ").join(
                    sql.Identifier(c) if c in existentes else sql.SQL("NULL")
                    for c in COLUMNAS.values()
                ),
                sql.Identifier("public", TABLA),
                sql.SQL("WHERE orden = %s" if orden else "")
            ),
            (orden,) if orden else ()
        )
        actividades = [dict(zip(COLUMNAS, fila)) for fila in cursor.fetchall()]

        cursor.execute(
            sql.SQL("SELECT MAX(fecha_actualizacion) FROM {}").format(
                sql.Identifier("public", TABLA)
            )
        )
        ultima = cursor.fetchone()[0]

    for a in actividades:
        a["duracion"] = a_numero(a["duracion"])
        a["horas"] = a_horas(a["duracion"], a["unidad"])

    return actividades, ultima.isoformat() if ultima else None


def resumir(actividades):
    """Tiempo planificado y procedimientos de una orden."""

    en_dias = [
        a for a in actividades
        if a["horas"] is None and normalizar_unidad(a["unidad"]) in UNIDADES_DIA
    ]

    return dict(
        actividades=len(actividades),
        horas=round(sum(a["horas"] or 0 for a in actividades), 2),
        # No estan incluidos en las horas
        dias=round(sum(a["duracion"] for a in en_dias), 2),
        # Tienen duracion, pero sin unidad o en una que no se conoce
        sinConvertir=sum(a["horas"] is None for a in actividades) - len(en_dias),
        # Procedimientos: actividades con texto breve
        conTexto=sum(bool((a["descripcion"] or "").strip()) for a in actividades),
    )


def responder(funcion):

    try:
        return funcion()

    except SinOperaciones:
        return jsonify(
            ok=False,
            codigo="SIN_OPERACIONES",
            error="Falta cargar IW49N en Neon con la columna Duración normal."
        ), 503

    except Exception:
        current_app.logger.exception("Error consultando IW49N")
        return jsonify(
            ok=False,
            error="No se pudo consultar Neon. Revise la terminal de la API."
        ), 500


@bp.get("/api/iw49n/consultar")
def consultar_iw49n():
    """?orden=numero -> actividades de la orden y total de horas"""

    orden = request.args.get("orden", "").strip()

    if not re.fullmatch(r"[0-9]{1,20}", orden):
        return jsonify(ok=False, error="El número de orden no es válido."), 400

    def consulta():
        actividades, ultima = leer_actividades(orden)
        return jsonify(
            ok=True,
            data=actividades,
            resumen=resumir(actividades),
            lastUpdate=ultima
        )

    return responder(consulta)


@bp.get("/api/iw49n/resumen")
def resumen_iw49n():
    """Horas y procedimientos de cada orden: { orden: resumen }"""

    def consulta():
        actividades, ultima = leer_actividades()

        por_orden = {}
        for a in actividades:
            por_orden.setdefault(a["orden"], []).append(a)

        return jsonify(
            ok=True,
            data={orden: resumir(lista) for orden, lista in por_orden.items()},
            total=len(actividades),
            lastUpdate=ultima
        )

    return responder(consulta)
