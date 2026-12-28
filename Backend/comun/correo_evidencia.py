from email.message import EmailMessage
from pathlib import Path
import os
import re
import smtplib
import ssl
import unicodedata

from flask import current_app


# =====================================================
# EVIDENCIAS A ONEDRIVE, POR CORREO
# =====================================================
# Cada evidencia nueva se envia como adjunto. Un flujo de Power Automate
# detecta el asunto y guarda el adjunto, con ese mismo nombre, en la
# carpeta Evidencia de OneDrive.
#
# Variables de entorno (en Vercel, nunca en el repositorio):
#   CORREO_SERVIDOR   por ejemplo smtp.gmail.com
#   CORREO_USUARIO    cuenta que envia
#   CORREO_CLAVE      clave de aplicacion de esa cuenta
#   CORREO_DESTINO    correo donde escucha el flujo
#   CORREO_PUERTO     opcional: 587 si no se indica, o 465
#
# Sin ellas no se envia nada y el portal funciona igual.

# El flujo filtra por este texto: si cambia aqui, hay que cambiarlo alla
ASUNTO = "EVIDENCIA-PORTAL"

VARIABLES = ("CORREO_SERVIDOR", "CORREO_USUARIO", "CORREO_CLAVE", "CORREO_DESTINO")

SEGUNDOS_ESPERA = 15

EXTENSIONES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "application/pdf": ".pdf",
}


def nombre_adjunto(modulo, mes, orden, tipo, id, nombre, mime):
    """WCM-Preventivo_2026-11_4001234_ANTES_12_motor.jpg

    El id evita que dos fotos con el mismo nombre se reemplacen.
    Sin tildes ni simbolos, para que llegue igual a OneDrive.
    """

    base = unicodedata.normalize("NFD", Path(nombre).stem)
    base = base.encode("ascii", "ignore").decode()
    base = re.sub(r"[^A-Za-z0-9]+", "-", base).strip("-")[:50].strip("-") or "archivo"

    return f"{modulo}_{mes}_{orden}_{tipo}_{id}_{base}{EXTENSIONES[mime]}"


def enviar(adjunto, mime, contenido):

    servidor, usuario, clave, destino = (os.environ[v].strip() for v in VARIABLES)
    puerto = int(os.getenv("CORREO_PUERTO", "").strip() or 587)

    mensaje = EmailMessage()
    mensaje["Subject"] = f"{ASUNTO} {adjunto}"
    mensaje["From"] = usuario
    mensaje["To"] = destino
    mensaje.set_content("Evidencia subida al portal de mantenimiento.")

    principal, secundario = mime.split("/")
    mensaje.add_attachment(
        contenido, maintype=principal, subtype=secundario, filename=adjunto
    )

    seguro = ssl.create_default_context()

    if puerto == 465:
        conexion = smtplib.SMTP_SSL(
            servidor, puerto, timeout=SEGUNDOS_ESPERA, context=seguro
        )
    else:
        conexion = smtplib.SMTP(servidor, puerto, timeout=SEGUNDOS_ESPERA)

    with conexion:
        if puerto != 465:
            conexion.starttls(context=seguro)
        conexion.login(usuario, clave)
        conexion.send_message(mensaje)


def enviar_evidencia(modulo, mes, orden, tipo, id, nombre, mime, contenido):
    """True: enviada. False: fallo. None: el envio no esta configurado.

    Se llama con la evidencia ya guardada en Neon, por eso nunca da error.
    """

    faltan = [v for v in VARIABLES if not os.getenv(v, "").strip()]

    if len(faltan) == len(VARIABLES):
        return None

    try:
        if faltan:
            raise ValueError(f"Faltan variables de entorno: {', '.join(faltan)}")

        enviar(
            nombre_adjunto(modulo, mes, orden, tipo, id, nombre, mime),
            mime,
            contenido
        )
        return True

    except Exception:
        current_app.logger.exception(
            "No se pudo enviar por correo la evidencia %s de la orden %s", id, orden
        )
        return False
