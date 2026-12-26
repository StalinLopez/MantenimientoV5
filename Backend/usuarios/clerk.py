"""Inicio de sesión con Clerk: valida el token y consulta los datos de la persona."""

from functools import lru_cache
import json
import os
import re
import urllib.error
import urllib.request

import jwt


API_CLERK = os.getenv("CLERK_API_URL", "https://api.clerk.com").rstrip("/")

# Clerk rechaza el nombre de cliente que Python envia por defecto
AGENTE = "portal-mantenimiento/1.0"


class SinConfigurar(Exception):
    """Falta CLERK_SECRET_KEY en las variables del backend."""


class SesionInvalida(Exception):
    """No hay token, vencio o no lo firmo Clerk."""


def cabeceras():
    clave = os.getenv("CLERK_SECRET_KEY", "").strip()
    if not clave:
        raise SinConfigurar
    return {"Authorization": f"Bearer {clave}", "User-Agent": AGENTE}


@lru_cache(maxsize=1)
def claves_publicas():
    # Guarda las claves en memoria: no consulta a Clerk en cada solicitud
    return jwt.PyJWKClient(f"{API_CLERK}/v1/jwks", headers=cabeceras(), timeout=10)


def leer_sesion(encabezado, origen_permitido):
    """Devuelve los datos del token de 'Authorization: Bearer ...'."""

    tipo, _, token = (encabezado or "").partition(" ")
    if tipo.lower() != "bearer" or not token:
        raise SesionInvalida

    try:
        clave = claves_publicas().get_signing_key_from_jwt(token)
        datos = jwt.decode(
            token, clave.key, algorithms=["RS256"], leeway=5,
            options={"require": ["exp", "nbf", "sub"]}
        )
    except jwt.PyJWKClientConnectionError:
        raise   # Clerk no respondio: no es culpa de la sesion
    except jwt.PyJWTError as error:
        raise SesionInvalida from error

    # azp = pagina que pidio el token; Clerk recomienda comprobarla
    if datos.get("azp") and not origen_permitido(datos["azp"]):
        raise SesionInvalida
    if datos.get("sts") == "pending":
        raise SesionInvalida

    return datos


def leer_persona(clerk_id):
    """Correo y nombre segun Clerk, no segun lo que diga el navegador."""

    if not re.fullmatch(r"\w+", clerk_id):
        raise SesionInvalida

    solicitud = urllib.request.Request(
        f"{API_CLERK}/v1/users/{clerk_id}", headers=cabeceras()
    )
    try:
        with urllib.request.urlopen(solicitud, timeout=10) as respuesta:
            persona = json.load(respuesta)
    except urllib.error.HTTPError as error:
        if error.code == 404:
            raise SesionInvalida from error
        raise

    correos = persona.get("email_addresses") or []
    principal = next(
        (c for c in correos if c["id"] == persona.get("primary_email_address_id")),
        correos[0] if correos else {}
    )
    partes = (persona.get("first_name"), persona.get("last_name"))
    nombre = " ".join(p.strip() for p in partes if p and p.strip())

    return dict(
        correo=principal.get("email_address", ""),
        nombre=nombre or persona.get("username") or "",
    )
