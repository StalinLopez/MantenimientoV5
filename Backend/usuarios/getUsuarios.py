import os

import psycopg
from psycopg.rows import dict_row
from flask import Blueprint, current_app, g, jsonify, request

from usuarios.clerk import SesionInvalida, SinConfigurar, leer_persona, leer_sesion


bp = Blueprint("usuarios", __name__)


# =====================================================
# USUARIOS QUE INGRESAN CON CLERK
# =====================================================
# La tabla se crea una sola vez con tablas.sql

RUTAS_LIBRES = {"/api/estado"}


def comprobar_sesion(origen_permitido):
    """Devuelve la respuesta de error, o None si la sesion es valida."""

    try:
        g.sesion = leer_sesion(request.headers.get("Authorization"), origen_permitido)
        return None

    except SesionInvalida:
        return jsonify(
            ok=False, codigo="SIN_SESION",
            error="Su sesión no es válida o venció. Ingrese otra vez."
        ), 401

    except SinConfigurar:
        return jsonify(
            ok=False, codigo="SIN_CLERK",
            error="Falta configurar CLERK_SECRET_KEY en el backend."
        ), 503

    except Exception:
        current_app.logger.exception("Error comprobando la sesión con Clerk")
        return jsonify(ok=False, error="No se pudo comprobar la sesión con Clerk."), 502


def proteger_api(app, origen_permitido):
    """Registrar el ingreso siempre pide sesion. Las demas rutas, solo con
    EXIGIR_LOGIN=1: la pagina anterior no tiene login y dejaria de funcionar."""

    @app.before_request
    def revisar():
        if request.method == "OPTIONS" or not request.path.startswith("/api/"):
            return None
        if request.path in RUTAS_LIBRES:
            return None

        exigir = os.getenv("EXIGIR_LOGIN", "").strip() == "1"
        if exigir or request.blueprint == bp.name:
            return comprobar_sesion(origen_permitido)
        return None


@bp.post("/api/usuarios/ingreso")
def registrar_ingreso():
    """Guarda a la persona la primera vez y actualiza su ultimo ingreso."""

    try:
        persona = leer_persona(g.sesion["sub"])

        with psycopg.connect(
            os.environ["DATABASE_URL"], row_factory=dict_row, connect_timeout=15
        ) as conexion, conexion.cursor() as cursor:
            cursor.execute(
                """
                INSERT INTO public.usuarios (clerk_id, correo, nombre)
                VALUES (%s, %s, %s)
                ON CONFLICT (clerk_id) DO UPDATE SET
                    correo = EXCLUDED.correo,
                    nombre = EXCLUDED.nombre,
                    ultimo_ingreso = now()
                RETURNING correo, nombre, primer_ingreso, ultimo_ingreso
                """,
                (g.sesion["sub"], persona["correo"], persona["nombre"])
            )
            fila = cursor.fetchone()

        return jsonify(ok=True, data=dict(
            correo=fila["correo"],
            nombre=fila["nombre"],
            primerIngreso=fila["primer_ingreso"].isoformat(),
            ultimoIngreso=fila["ultimo_ingreso"].isoformat(),
        ))

    except SesionInvalida:
        return jsonify(
            ok=False, codigo="SIN_SESION", error="Clerk no reconoce a este usuario."
        ), 401

    except psycopg.errors.UndefinedTable:
        return jsonify(
            ok=False, codigo="SIN_TABLAS",
            error="Falta ejecutar Backend/usuarios/tablas.sql en Neon."
        ), 503

    except Exception:
        current_app.logger.exception("Error registrando el ingreso")
        return jsonify(ok=False, error="No se pudo registrar su ingreso."), 500
