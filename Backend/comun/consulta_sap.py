from datetime import date, datetime, time
from decimal import Decimal
import os

import psycopg
from psycopg import sql
from psycopg.rows import dict_row
from flask import jsonify, current_app, request


# =====================================================
# CONSULTA COMUN PARA LAS TABLAS SAP CARGADAS EN NEON
# =====================================================
# Parametros que aceptan todas las APIs que usan consultar_tabla:
#   ?pagina=1&limite=1000     paginacion
#   ?buscar=texto             busca en las columnas de texto principales
#   ?desde=AAAA-MM-DD&hasta=AAAA-MM-DD   si la tabla tiene fecha
#   ?columna=valor            filtro exacto (solo columnas permitidas)

LIMITE_DEFECTO = 1000

# Vercel no permite respuestas de mas de 4.5 MB
LIMITE_MAXIMO = 2000


def a_json(valor):

    if isinstance(valor, Decimal):
        return float(valor)

    if isinstance(valor, (datetime, date, time)):
        return valor.isoformat()

    return valor


def leer_entero(nombre, defecto):

    valor = request.args.get(nombre, "").strip()

    if not valor:
        return defecto

    # Maximo 6 digitos: evita desbordar el OFFSET de PostgreSQL
    if not (valor.isascii() and valor.isdigit()) or not 1 <= int(valor) <= 999999:
        raise ValueError(f"'{nombre}' debe ser un número entre 1 y 999999.")

    return int(valor)


def leer_fecha(nombre):

    valor = request.args.get(nombre, "").strip()

    if not valor:
        return None

    try:
        return datetime.strptime(valor, "%Y-%m-%d").date().isoformat()
    except ValueError:
        raise ValueError(f"'{nombre}' debe tener el formato AAAA-MM-DD.") from None


def armar_condiciones(filtros, busqueda, columna_fecha):

    condiciones = []
    parametros = []

    for columna in filtros:

        valor = request.args.get(columna, "").strip()

        if valor:
            condiciones.append(
                sql.SQL("{} = %s").format(sql.Identifier(columna))
            )
            parametros.append(valor)

    buscar = request.args.get("buscar", "").strip()

    if buscar:

        # % y _ se buscan como texto normal
        patron = (
            buscar.replace("\\", "\\\\")
            .replace("%", "\\%")
            .replace("_", "\\_")
        )

        condiciones.append(
            sql.SQL("({})").format(
                sql.SQL(" OR ").join(
                    sql.SQL("{} ILIKE %s").format(sql.Identifier(c))
                    for c in busqueda
                )
            )
        )
        parametros.extend([f"%{patron}%"] * len(busqueda))

    if columna_fecha:

        for nombre, operador in (("desde", ">="), ("hasta", "<=")):

            fecha = leer_fecha(nombre)

            if fecha:
                condiciones.append(
                    sql.SQL("{} " + operador + " %s").format(
                        sql.Identifier(columna_fecha)
                    )
                )
                parametros.append(fecha)

    if not condiciones:
        return sql.SQL(""), parametros

    return (
        sql.SQL("WHERE ") + sql.SQL(" AND ").join(condiciones),
        parametros
    )


def consultar_tabla(
    tabla, columnas, filtros, busqueda, orden,
    columna_fecha=None, columna_actualizacion="fecha_actualizacion"
):
    """Devuelve una pagina de la tabla, con las columnas de la carga SAP."""

    try:
        pagina = leer_entero("pagina", 1)
        limite = min(leer_entero("limite", LIMITE_DEFECTO), LIMITE_MAXIMO)

        donde, parametros = armar_condiciones(
            filtros, busqueda, columna_fecha
        )

    except ValueError as error:
        return jsonify(ok=False, error=str(error)), 400

    origen = sql.Identifier("public", tabla)

    try:
        with psycopg.connect(
            os.environ["DATABASE_URL"],
            row_factory=dict_row,
            connect_timeout=15
        ) as conexion:

            with conexion.cursor() as cursor:

                cursor.execute(
                    sql.SQL("SELECT COUNT(*) AS total FROM {} {}").format(
                        origen, donde
                    ),
                    parametros
                )
                total = cursor.fetchone()["total"]

                # "id" al final: orden estable entre paginas
                cursor.execute(
                    sql.SQL(
                        "SELECT {} FROM {} {} ORDER BY {}, id LIMIT %s OFFSET %s"
                    ).format(
                        sql.SQL(", ").join(map(sql.Identifier, columnas)),
                        origen,
                        donde,
                        sql.SQL(orden)
                    ),
                    [*parametros, limite, (pagina - 1) * limite]
                )
                filas = cursor.fetchall()

                ultima = None

                if columna_actualizacion:
                    cursor.execute(
                        sql.SQL("SELECT MAX({}) AS ultima FROM {}").format(
                            sql.Identifier(columna_actualizacion), origen
                        )
                    )
                    ultima = cursor.fetchone()["ultima"]

        return jsonify(
            ok=True,
            data=[
                {c: a_json(v) for c, v in fila.items()}
                for fila in filas
            ],
            cantidad=len(filas),
            total=total,
            pagina=pagina,
            limite=limite,
            totalPaginas=(total + limite - 1) // limite,
            lastUpdate=ultima.isoformat() if ultima else None,
        )

    except Exception:
        current_app.logger.exception("Error consultando la tabla %s", tabla)

        return jsonify(
            ok=False,
            error="No se pudo consultar Neon. Revise la terminal de la API."
        ), 500
