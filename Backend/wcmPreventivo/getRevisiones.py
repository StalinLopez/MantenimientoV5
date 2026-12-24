from functools import wraps
import os
import re

import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from flask import Blueprint, Response, jsonify, current_app, request


bp = Blueprint("wcm_preventivo", __name__)


# =====================================================
# REVISIONES DEL CHECKLIST: MANTENIMIENTO PREVENTIVO
# =====================================================
# Guarda lo que decide la persona que revisa. Los datos de SAP
# se siguen leyendo con las APIs de IW39, IW47, MB51, MM60, IP18 e IA09.
# Las tablas se crean una sola vez con tablas.sql

# Mismas claves que CRITERIOS en FrontEnd/Scripts/wcmPreventivo/calculos.js
CRITERIOS = {
    "repuestos", "frecuencia", "manoObra", "horas", "paro", "costo",
    "instrucciones", "fecha", "notifClara", "notifTiempo", "reserva",
    "evidenciaUso", "capex",
}
MARCAS = {"cumple", "no", "na"}

TIPOS_EVIDENCIA = {"ANTES", "DESPUES", "PDA"}

# Vercel no acepta solicitudes de mas de 4.5 MB
TAMANO_MAXIMO = 4 * 1024 * 1024


# =====================================================
# UTILIDADES
# =====================================================

def conectar():
    return psycopg.connect(
        os.environ["DATABASE_URL"],
        row_factory=dict_row,
        connect_timeout=15
    )


def proteger(funcion):
    """Respuesta comun para datos no validos y errores de la base."""

    @wraps(funcion)
    def envoltura(*args, **kwargs):
        try:
            return funcion(*args, **kwargs)

        except ValueError as error:
            return jsonify(ok=False, error=str(error)), 400

        except psycopg.errors.UndefinedTable:
            return jsonify(
                ok=False,
                codigo="SIN_TABLAS",
                error="Falta ejecutar Backend/wcmPreventivo/tablas.sql en Neon."
            ), 503

        except Exception:
            current_app.logger.exception("Error en WCM Preventivo")
            return jsonify(
                ok=False,
                error="No se pudo consultar Neon. Revise la terminal de la API."
            ), 500

    return envoltura


def cuerpo():
    datos = request.get_json(silent=True)
    if not isinstance(datos, dict):
        raise ValueError("No se recibieron datos.")
    return datos


def validar_orden(valor):
    if not isinstance(valor, str) or not re.fullmatch(r"[0-9]{1,20}", valor):
        raise ValueError("El número de orden no es válido.")
    return valor


def validar_mes(valor):
    if not isinstance(valor, str) or not re.fullmatch(r"[0-9]{4}-(0[1-9]|1[0-2])", valor):
        raise ValueError("El mes debe tener el formato AAAA-MM.")
    return valor


def validar_texto(valor, nombre, maximo):
    if not isinstance(valor, str) or len(valor) > maximo or "\x00" in valor:
        raise ValueError(f"'{nombre}' debe ser un texto de hasta {maximo} caracteres.")
    return valor.strip()


def validar_criterios(valor, nombre):
    if not isinstance(valor, dict) or not set(valor) <= CRITERIOS:
        raise ValueError(f"'{nombre}' contiene características que no existen.")
    return valor


def validar_ordenes_capex(lista):
    """[{orden, medida, monto}]: medida vacia = CAPEX sin trazabilidad."""

    if not isinstance(lista, list) or len(lista) > 2000:
        raise ValueError("'ordenesCapex' debe ser una lista de hasta 2000 órdenes.")

    limpias = {}
    for x in lista:
        if not isinstance(x, dict):
            raise ValueError("Cada orden CAPEX debe tener orden, medida y monto.")
        monto = x.get("monto")
        if monto is not None and (type(monto) not in (int, float) or not 0 <= monto <= 1e9):
            raise ValueError("El monto CAPEX debe ser un número positivo.")
        orden = validar_orden(x.get("orden"))
        limpias[orden] = dict(
            orden=orden,
            medida=validar_texto(x.get("medida", ""), "medida", 100),
            monto=monto,
        )
    return list(limpias.values())


def revision_json(fila, evidencias):
    return dict(
        orden=fila["orden"],
        mes=fila["mes"],
        marcas=fila["marcas"],
        observaciones=fila["observaciones"],
        accionMejora=fila["accion_mejora"],
        revisor=fila["revisor"],
        actualizado=fila["actualizado"].isoformat(),
        evidencias=evidencias,
    )


def evidencia_json(fila):
    return dict(
        id=fila["id"],
        tipo=fila["tipo"],
        nombre=fila["nombre"],
        mime=fila["mime"],
        creado=fila["creado"].isoformat(),
    )


def tipo_archivo(contenido):
    """Reconoce el archivo por su contenido, no por su nombre."""

    if contenido.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if contenido.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if contenido.startswith(b"%PDF-"):
        return "application/pdf"

    raise ValueError("Solo se aceptan fotos JPG o PNG y archivos PDF.")


# =====================================================
# REVISIONES
# =====================================================

@bp.get("/api/wcm/revisiones")
@proteger
def listar_revisiones():
    """?mes=AAAA-MM  o  ?orden=numero"""

    if request.args.get("orden"):
        columna, valor = "orden", validar_orden(request.args["orden"])
    else:
        columna, valor = "mes", validar_mes(request.args.get("mes"))

    with conectar() as conexion, conexion.cursor() as cursor:

        cursor.execute(
            f"SELECT * FROM public.wcm_revisiones WHERE {columna} = %s ORDER BY orden",
            (valor,)
        )
        filas = cursor.fetchall()

        # Sin el contenido: el archivo se pide aparte
        cursor.execute(
            f"""
            SELECT e.id, e.orden, e.tipo, e.nombre, e.mime, e.creado
            FROM public.wcm_evidencias e
            JOIN public.wcm_revisiones r ON r.orden = e.orden
            WHERE r.{columna} = %s
            ORDER BY e.id
            """,
            (valor,)
        )
        evidencias = {}
        for e in cursor.fetchall():
            evidencias.setdefault(e["orden"], []).append(evidencia_json(e))

    return jsonify(
        ok=True,
        data=[revision_json(f, evidencias.get(f["orden"], [])) for f in filas]
    )


@bp.post("/api/wcm/revisiones")
@proteger
def agregar_a_muestra():
    """Agrega ordenes a la muestra. Si ya estaban, no cambia su revision."""

    datos = cuerpo()
    mes = validar_mes(datos.get("mes"))
    ordenes = datos.get("ordenes")

    if not isinstance(ordenes, list) or not 1 <= len(ordenes) <= 500:
        raise ValueError("Envíe entre 1 y 500 órdenes.")

    ordenes = [validar_orden(o) for o in ordenes]

    with conectar() as conexion, conexion.cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO public.wcm_revisiones (orden, mes)
            SELECT DISTINCT o, %s FROM unnest(%s::text[]) AS o
            ON CONFLICT (orden) DO NOTHING
            """,
            (mes, ordenes)
        )

    return jsonify(ok=True), 201


@bp.put("/api/wcm/revisiones/<orden>")
@proteger
def guardar_revision(orden):

    orden = validar_orden(orden)
    datos = cuerpo()

    mes = validar_mes(datos.get("mes"))
    marcas = validar_criterios(datos.get("marcas"), "marcas")

    if not all(isinstance(m, str) and m in MARCAS for m in marcas.values()):
        raise ValueError("Cada marca debe ser cumple, no o na.")

    observaciones = {
        clave: validar_texto(texto, "observación", 500)
        for clave, texto in
        validar_criterios(datos.get("observaciones"), "observaciones").items()
    }
    accion = validar_texto(datos.get("accionMejora"), "acción de mejora", 2000)
    revisor = validar_texto(datos.get("revisor"), "revisor", 80)

    with conectar() as conexion, conexion.cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO public.wcm_revisiones
                (orden, mes, marcas, observaciones, accion_mejora, revisor)
            VALUES (%s, %s, %s, %s, %s, %s)
            ON CONFLICT (orden) DO UPDATE SET
                mes = EXCLUDED.mes,
                marcas = EXCLUDED.marcas,
                observaciones = EXCLUDED.observaciones,
                accion_mejora = EXCLUDED.accion_mejora,
                revisor = EXCLUDED.revisor,
                actualizado = now()
            """,
            (orden, mes, Jsonb(marcas), Jsonb(observaciones), accion, revisor)
        )

    return jsonify(ok=True)


@bp.delete("/api/wcm/revisiones/<orden>")
@proteger
def quitar_de_muestra(orden):
    """Quita la orden de la muestra junto con su revision y evidencias."""

    with conectar() as conexion, conexion.cursor() as cursor:
        cursor.execute(
            "DELETE FROM public.wcm_revisiones WHERE orden = %s",
            (validar_orden(orden),)
        )

    return jsonify(ok=True)


# =====================================================
# EVIDENCIAS (FOTOS Y PDA)
# =====================================================

@bp.post("/api/wcm/revisiones/<orden>/evidencias")
@proteger
def subir_evidencia(orden):

    orden = validar_orden(orden)
    tipo = request.form.get("tipo", "")
    archivo = request.files.get("archivo")

    if tipo not in TIPOS_EVIDENCIA:
        raise ValueError("El tipo de evidencia no es válido.")
    if not archivo:
        raise ValueError("No se recibió el archivo.")

    contenido = archivo.read(TAMANO_MAXIMO + 1)

    if len(contenido) > TAMANO_MAXIMO:
        raise ValueError("El archivo supera los 4 MB.")

    mime = tipo_archivo(contenido)
    nombre = validar_texto(archivo.filename or "archivo", "nombre", 200)

    with conectar() as conexion, conexion.cursor() as cursor:

        cursor.execute(
            "SELECT 1 FROM public.wcm_revisiones WHERE orden = %s", (orden,)
        )
        if not cursor.fetchone():
            raise ValueError("Primero agregue la orden a la muestra.")

        cursor.execute(
            """
            INSERT INTO public.wcm_evidencias (orden, tipo, nombre, mime, contenido)
            VALUES (%s, %s, %s, %s, %s)
            RETURNING id, tipo, nombre, mime, creado
            """,
            (orden, tipo, nombre, mime, contenido)
        )
        fila = cursor.fetchone()

    return jsonify(ok=True, data=evidencia_json(fila)), 201


@bp.get("/api/wcm/evidencias/<int:id>")
@proteger
def ver_evidencia(id):

    with conectar() as conexion, conexion.cursor() as cursor:
        cursor.execute(
            "SELECT mime, contenido FROM public.wcm_evidencias WHERE id = %s",
            (id,)
        )
        fila = cursor.fetchone()

    if not fila:
        return jsonify(ok=False, error="La evidencia no existe."), 404

    return Response(
        fila["contenido"],
        mimetype=fila["mime"],
        headers={"X-Content-Type-Options": "nosniff"}
    )


@bp.delete("/api/wcm/evidencias/<int:id>")
@proteger
def eliminar_evidencia(id):

    with conectar() as conexion, conexion.cursor() as cursor:
        cursor.execute("DELETE FROM public.wcm_evidencias WHERE id = %s", (id,))

    return jsonify(ok=True)


# =====================================================
# PARAMETROS ACORDADOS CON EL STAFF
# =====================================================

@bp.get("/api/wcm/parametros")
@proteger
def leer_parametros():

    with conectar() as conexion, conexion.cursor() as cursor:
        cursor.execute("SELECT valor FROM public.wcm_parametros WHERE id = 1")
        fila = cursor.fetchone()

    # null: la pagina usa sus valores por defecto
    return jsonify(ok=True, data=fila["valor"] if fila else None)


@bp.put("/api/wcm/parametros")
@proteger
def guardar_parametros():

    datos = cuerpo()

    valor = {}
    for clave in ("toleranciaDias", "limiteNotificarDias"):
        numero = datos.get(clave)
        if type(numero) is not int or not 0 <= numero <= 90:
            raise ValueError(f"'{clave}' debe ser un número entero entre 0 y 90.")
        valor[clave] = numero

    # Porcentaje entre horas planificadas (IW49N) y notificadas (IW47)
    tolerancia = datos.get("toleranciaHoras", 20)
    if type(tolerancia) is not int or not 0 <= tolerancia <= 100:
        raise ValueError("'toleranciaHoras' debe ser un número entero entre 0 y 100.")
    valor["toleranciaHoras"] = tolerancia

    for clave in ("gruposInsumos", "palabrasInsumos", "lineasCriticas"):
        lista = datos.get(clave)
        if not isinstance(lista, list) or len(lista) > 100:
            raise ValueError(f"'{clave}' debe ser una lista de hasta 100 valores.")
        valor[clave] = [validar_texto(x, clave, 100) for x in lista]

    if "ordenesCapex" in datos:
        valor["ordenesCapex"] = validar_ordenes_capex(datos["ordenesCapex"])

    # "||" conserva la lista CAPEX si la envia una pagina antigua que no la conoce
    with conectar() as conexion, conexion.cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO public.wcm_parametros (id, valor) VALUES (1, %s)
            ON CONFLICT (id) DO UPDATE SET valor = wcm_parametros.valor || EXCLUDED.valor
            RETURNING valor
            """,
            (Jsonb(valor),)
        )
        valor = cursor.fetchone()["valor"]

    return jsonify(ok=True, data=valor)
