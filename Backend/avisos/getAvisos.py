from flask import Blueprint, jsonify, current_app
from psycopg.rows import dict_row
import psycopg
import os
import hashlib
import json

bp = Blueprint("avisos", __name__)

# =====================================================
# 1. CONEXION A NEON
# =====================================================
# El .env se carga una sola vez en Backend/app.py

DATABASE_URL = os.getenv("DATABASE_URL")

if not DATABASE_URL:
    raise ValueError("No se encontro DATABASE_URL")
# =====================================================
# 2. MAPA DE MESES
# =====================================================

MESES = {
    1: "enero",
    2: "febrero",
    3: "marzo",
    4: "abril",
    5: "mayo",
    6: "junio",
    7: "julio",
    8: "agosto",
    9: "septiembre",
    10: "octubre",
    11: "noviembre",
    12: "diciembre"
}

# =====================================================
# 4. CLASIFICACION DE AVISOS
# =====================================================

CLASIFICACIONES = {
    "ZS": "Emergente",
    "ZA": "Correctivo"
}

# =====================================================
# 5. ESTADOS SAP IW28
# =====================================================

ESTADOS = {
    "MEAB": "Aviso abierto",
    "MECE": "Aviso cerrado",
    "MECE ORAS": "Aviso cerrado",
    "METR ORAS": "Aviso cerrado",
    "METR MIMP ORAS": "Aviso cerrado"
}

from datetime import datetime, date, time


def convertir_fecha(valor):

    if valor is None or valor == "":
        return None

    if isinstance(valor, datetime):
        return valor.date()

    if isinstance(valor, date):
        return valor

    texto = str(valor).strip()

    formatos = [
        "%d/%m/%Y",
        "%Y-%m-%d",
        "%d.%m.%Y",
        "%d-%m-%Y",
        "%Y-%m-%d %H:%M:%S",
        "%d/%m/%Y %H:%M:%S"
    ]

    for formato in formatos:
        try:
            return datetime.strptime(
                texto, formato
            ).date()
        except ValueError:
            continue

    try:
        return datetime.fromisoformat(texto).date()
    except ValueError:
        current_app.logger.warning("Fecha no reconocida: %s", texto)
        return None


def convertir_hora(valor):

    if valor is None or valor == "":
        return ""

    if isinstance(valor, (datetime, time)):
        return valor.strftime("%H:%M:%S")

    texto = str(valor).strip()

    for formato in ["%H:%M:%S", "%H:%M", "%H%M%S"]:

        try:
            return datetime.strptime(
                texto, formato
            ).strftime("%H:%M:%S")

        except ValueError:
            continue

    try:
        return time.fromisoformat(texto).strftime("%H:%M:%S")
    except ValueError:
        return texto


def formatear_actualizacion(valor):

    if valor is None:
        return ""

    if isinstance(valor, datetime):
        return valor.strftime("%d/%m/%Y %H:%M:%S")

    texto = str(valor).strip()

    try:
        return datetime.fromisoformat(
            texto
        ).strftime("%d/%m/%Y %H:%M:%S")

    except ValueError:
        return texto


# =====================================================
# 7. CONSULTAR AVISOS DESDE NEON
# =====================================================

@bp.route("/api/iw28/consultar", methods=["GET"])
def consultar_iw28():

    try:

        # CONSULTAR BASE DE DATOS
        with psycopg.connect(
            DATABASE_URL,
            connect_timeout=20,
            row_factory=dict_row
        ) as conexion:

            with conexion.cursor() as cursor:

                cursor.execute("""
                    SELECT a.*, o.puesto_trabajo_responsable
                    FROM public.avisos AS a
                    LEFT JOIN public.ordenes AS o
                           ON o.orden = a.orden
                    ORDER BY a.fecha_aviso ASC NULLS LAST,
                             a.notificacion ASC
                """)

                registros = cursor.fetchall()

        datos = []

        # OBTENER ULTIMA ACTUALIZACION
        ultima_actualizacion = max(
            (
                fila["fecha_carga"]
                for fila in registros
                if fila["fecha_carga"] is not None
            ),
            default=None
        )

        # PROCESAR INFORMACION
        for fila in registros:

            fecha = convertir_fecha(fila["fecha_aviso"])
            hora = convertir_hora(fila["hora_creacion"])

            puesto = (
                fila["puesto_trabajo_resp"] or ""
            ).strip()

            status = " ".join(
                (fila["status_sistema"] or "").split()
            )

            orden = (
                str(fila["orden"]).strip()
                if fila["orden"] is not None
                else ""
            ) or None

            # Puesto de la orden (E_MEC 04, E_OPE 00...). Si el aviso no
            # tiene orden, se usa el area que trae el propio aviso.
            responsable = (
                (fila["puesto_trabajo_responsable"] or "").strip()
                or puesto
                or "Sin clasificar"
            )

            clasificacion = CLASIFICACIONES.get(
                (fila["clase_aviso"] or "").strip(),
                "Mal levantada"
            )

            estado_aviso = ESTADOS.get(
                status,
                "REVISAR"
            )

            # ESTADO DE TIEMPO PROVISIONAL
            # Pendiente incorporar IW47
            if status == "MECE" and not orden:

                estado_tiempo = "DENTRO DE TIEMPO"

            elif orden:

                estado_tiempo = "POR NOTIFICAR"

            else:

                estado_tiempo = "FUERA DE TIEMPO"

            # ESTADO FINAL PROVISIONAL
            # Pendiente incorporar IW39
            if estado_aviso == "Aviso cerrado" and orden:

                estado_final = "REVISAR"

            else:

                estado_final = estado_aviso

            # FORMATO JSON PARA LA PAGINA WEB
            datos.append({

                "mes": MESES.get(fecha.month, "")
                    if fecha else "",

                "clasificacion": clasificacion,

                "responsable": responsable,

                "notificacion": str(
                    fila["notificacion"]
                ),

                "orden": orden,

                "descripcion":
                    fila["descripcion"] or "",

                "descripcion1":
                    fila["descripcion_1"] or "",

                "descripcion2":
                    fila["descripcion_2"] or "",

                "fecha_Aviso":
                    fecha.strftime("%d/%m/%Y")
                    if fecha else "",

                "hora_creacion": hora,

                "puesto_trabajo_resp": puesto,

                "ubicacion_tecnica":
                    (fila["ubicacion_tecnica"] or "").strip(),

                "prioridad":
                    (fila["prioridad"] or "").strip(),

                "autor":
                    (fila["autor_aviso"] or "").strip(),

                "fechaContab": "",

                "dias": None,

                "estadoTiempo": estado_tiempo,

                "estadoAviso": estado_aviso,

                "statusAvisoIW28": status,

                "estadoOT": None,

                "estadoSAPOrden": None,

                "textoNotificacion": "",

                "costoReal": None,

                "estadoFinal": estado_final

            })

        # GENERAR VERSION ESTABLE
        version = hashlib.sha256(
            json.dumps(
                datos,
                ensure_ascii=False,
                sort_keys=True
            ).encode("utf-8")
        ).hexdigest()[:16]

        # RESPUESTA FINAL
        respuesta = {
            "ok": True,

            "lastUpdate":
                ultima_actualizacion.strftime(
                    "%d/%m/%Y %H:%M:%S"
                )
                if ultima_actualizacion else "",

            "version": version,

            "fromCache": False,

            "cantidadAvisos": len(datos),

            "data": datos
        }

        print(f"Consulta correcta: {len(datos)} avisos")

        return jsonify(respuesta)

    except Exception as error:

      current_app.logger.exception("Error consultando Neon")

      return jsonify({ 
        "ok": False,
        "mensaje": "Error consultando Neon",
        "error": type(error).__name__
        }), 500

