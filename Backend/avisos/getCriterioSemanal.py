from datetime import date
from functools import wraps

import psycopg
from psycopg.types.json import Jsonb
from flask import Blueprint, jsonify, current_app

from wcmPreventivo.getRevisiones import conectar, cuerpo, validar_texto


bp = Blueprint("criterio_semanal", __name__)


# =====================================================
# CRITERIO SEMANAL: PLANIFICACION A CORTO PLAZO
# =====================================================
# Guarda lo que marca la persona que revisa cada semana.
# Los datos de los avisos salen de /api/iw28/consultar y
# /api/avisos/estado-tiempo.
# La tabla se crea con criterio_semanal.sql

# Mismas claves que MARCAS en FrontEnd/Scripts/Avisos/criterio.js
MARCAS = {"metodo", "registro", "informacion", "atencion"}
RESULTADOS = {"cumple", "no"}
MAXIMO_ENTREVISTAS = 50


def proteger(funcion):

    @wraps(funcion)
    def envoltura(*args, **kwargs):
        try:
            return funcion(*args, **kwargs)

        except ValueError as error:
            return jsonify(ok=False, error=str(error)), 400

        except (psycopg.errors.UndefinedTable, psycopg.errors.UndefinedColumn):
            return jsonify(
                ok=False,
                codigo="SIN_TABLAS",
                error="Falta ejecutar Backend/avisos/criterio_semanal.sql en Neon."
            ), 503

        except Exception:
            current_app.logger.exception("Error en el criterio semanal")
            return jsonify(
                ok=False,
                error="No se pudo consultar Neon. Revise la terminal de la API."
            ), 500

    return envoltura


def validar_semana(valor):
    try:
        semana = date.fromisoformat(valor)
    except ValueError:
        raise ValueError("La semana debe tener el formato AAAA-MM-DD.") from None

    if semana.isoweekday() != 1:
        raise ValueError("La semana se identifica con la fecha de su lunes.")

    return semana


def validar_resultado(valor):
    if not isinstance(valor, str) or valor not in RESULTADOS:
        raise ValueError("Cada resultado debe ser cumple o no.")
    return valor


def validar_marcas(valor):
    if not isinstance(valor, dict) or not set(valor) <= MARCAS:
        raise ValueError("'marcas' contiene puntos que no existen.")
    return {clave: validar_resultado(m) for clave, m in valor.items()}


def validar_entrevistas(valor):
    if not isinstance(valor, list) or len(valor) > MAXIMO_ENTREVISTAS:
        raise ValueError(f"Envíe hasta {MAXIMO_ENTREVISTAS} entrevistas.")

    entrevistas = []
    for e in valor:
        if not isinstance(e, dict):
            raise ValueError("Cada entrevista debe tener área y resultado.")

        area = validar_texto(e.get("area"), "área", 80)
        if not area:
            raise ValueError("Escriba el área de cada entrevista.")

        entrevistas.append(dict(
            area=area,
            coordinador=validar_texto(e.get("coordinador"), "coordinador", 80),
            resultado=validar_resultado(e.get("resultado")),
        ))

    return entrevistas


def validar_evidencia(valor):
    """Documento del metodo, anomalias reportadas y reunion de la semana."""

    if not isinstance(valor, dict):
        raise ValueError("Falta la evidencia de la semana.")

    anomalias = valor.get("anomalias")
    if anomalias is not None and (
        type(anomalias) is not int or not 0 <= anomalias <= 100000
    ):
        raise ValueError("Las anomalías reportadas deben ser un número entero.")

    reunion = validar_texto(valor.get("fechaReunion"), "fecha de la reunión", 10)
    if reunion:
        try:
            date.fromisoformat(reunion)
        except ValueError:
            raise ValueError("La fecha de la reunión no es válida.") from None

    return dict(
        documento=validar_texto(valor.get("documento"), "documento", 300),
        anomalias=anomalias,
        fechaReunion=reunion,
    )


@bp.get("/api/avisos/criterio/<semana>")
@proteger
def leer_criterio(semana):

    semana = validar_semana(semana)

    with conectar() as conexion, conexion.cursor() as cursor:
        cursor.execute(
            "SELECT * FROM public.avisos_criterio_semanal WHERE semana = %s",
            (semana,)
        )
        fila = cursor.fetchone()

        # El metodo no cambia cada semana: se propone el ultimo documento
        cursor.execute(
            """
            SELECT evidencia ->> 'documento' AS documento
            FROM public.avisos_criterio_semanal
            WHERE semana < %s AND evidencia ->> 'documento' <> ''
            ORDER BY semana DESC LIMIT 1
            """,
            (semana,)
        )
        anterior = cursor.fetchone()

    # null: la semana aun no se revisa
    documento = anterior["documento"] if anterior else ""

    return jsonify(ok=True, documentoAnterior=documento, data=fila and dict(
        marcas=fila["marcas"],
        entrevistas=fila["entrevistas"],
        evidencia=fila["evidencia"],
        observaciones=fila["observaciones"],
        accionMejora=fila["accion_mejora"],
        revisor=fila["revisor"],
        actualizado=fila["actualizado"].isoformat(),
    ))


@bp.put("/api/avisos/criterio/<semana>")
@proteger
def guardar_criterio(semana):

    semana = validar_semana(semana)
    datos = cuerpo()

    valores = (
        semana,
        Jsonb(validar_marcas(datos.get("marcas"))),
        Jsonb(validar_entrevistas(datos.get("entrevistas"))),
        Jsonb(validar_evidencia(datos.get("evidencia"))),
        validar_texto(datos.get("observaciones"), "observaciones", 2000),
        validar_texto(datos.get("accionMejora"), "acción de mejora", 2000),
        validar_texto(datos.get("revisor"), "revisor", 80),
    )

    with conectar() as conexion, conexion.cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO public.avisos_criterio_semanal
                (semana, marcas, entrevistas, evidencia,
                 observaciones, accion_mejora, revisor)
            VALUES (%s, %s, %s, %s, %s, %s, %s)
            ON CONFLICT (semana) DO UPDATE SET
                marcas = EXCLUDED.marcas,
                entrevistas = EXCLUDED.entrevistas,
                evidencia = EXCLUDED.evidencia,
                observaciones = EXCLUDED.observaciones,
                accion_mejora = EXCLUDED.accion_mejora,
                revisor = EXCLUDED.revisor,
                actualizado = now()
            RETURNING actualizado
            """,
            valores
        )
        actualizado = cursor.fetchone()["actualizado"]

    return jsonify(ok=True, actualizado=actualizado.isoformat())
