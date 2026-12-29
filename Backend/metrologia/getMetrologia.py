from datetime import date, datetime
from functools import wraps
import re
import unicodedata

import psycopg
from flask import Blueprint, Response, jsonify, request

from metrologia.planes import ES_PLAN_01, TEXTO_POSICION
from ordenes.getOrdenes import SQL as SQL_ORDENES, TOLERANCIA_DIAS, ZONA, procesar
from wcmPreventivo.getRevisiones import (
    TAMANO_MAXIMO, conectar, cuerpo, proteger, tipo_archivo, validar_orden, validar_texto
)


bp = Blueprint("metrologia", __name__)


# =====================================================
# METROLOGIA: CALIBRACION DE INSTRUMENTOS
# =====================================================
# Las ordenes y sus fechas vienen de SAP (IW39, IW47 e IP18).
# Lo que SAP no trae (servicio, certificados y validacion) se guarda
# en las tablas de tablas.sql

SERVICIOS = {"", "AIRE", "VAPOR", "FRIO", "ELECTRICIDAD", "AGUA", "OTRO"}
# El servicio sale de la Descripción que sigue a Ubicac.técnica en IW39, como
# "Estación tratamiento de agua, ETA" o "Vapor". Palabras sin tildes; las que
# terminan en * aceptan cualquier final. Para reconocer otra, basta agregarla.
PALABRAS_SERVICIO = {
    "AGUA": ["AGUA", "AGUAS", "ETA"],
    "VAPOR": ["VAPOR", "CALDER*"],
    "AIRE": ["AIRE", "COMPRESOR*"],
    "FRIO": ["FRIO", "AMONIACO", "REFRIGERA*", "CHILLER*", "GLICOL"],
    "ELECTRICIDAD": ["ELECTRIC*", "ENERGIA", "SUBESTACION*", "TRANSFORMADOR*"],
}
PATRON_SERVICIO = {
    servicio: re.compile(r"\b(" + "|".join(p.replace("*", r"\w*") for p in palabras) + r")\b")
    for servicio, palabras in PALABRAS_SERVICIO.items()
}

CALIBRACIONES = {"", "INTERNA", "EXTERNA"}
ROLES = {"CALIDAD", "METROLOGO"}

# Las PLAN 01xx, que son las que cuentan, se definen en planes.py.
# Los demas planes que dicen METROLOGIA (por ejemplo PLAN 05xx) tambien se
# devuelven, pero no cuentan para el cumplimiento. Se busca en el texto breve
# de la orden y en el de su posicion del plan (IP18).
ES_METROLOGIA = "{} ILIKE '%%metrolog%%'"

TEXTO_ORDEN = "COALESCE(t.texto_breve, '')"

SQL_METROLOGIA = f"""
WITH posiciones AS MATERIALIZED (
    SELECT plan_mantenimiento_preventivo::text AS plan,
           COALESCE(equipo::text, '') AS equipo,
           BOOL_OR({ES_METROLOGIA.format(TEXTO_POSICION)}) AS metrologia,
           BOOL_OR({ES_PLAN_01.format(TEXTO_POSICION)}) AS plan_01
    FROM public."Pos_Plan_Mantenimiento"
    WHERE {ES_METROLOGIA.format(TEXTO_POSICION)} OR {ES_PLAN_01.format(TEXTO_POSICION)}
    GROUP BY 1, 2
), candidatas AS (
    SELECT t.*,
           {ES_METROLOGIA.format(TEXTO_ORDEN)} OR COALESCE(p.metrologia, FALSE) AS dice_metrologia,
           {ES_PLAN_01.format(TEXTO_ORDEN)} OR COALESCE(p.plan_01, FALSE) AS dice_plan_01,
           -- Las del plan semanal del Excel son de metrologia, diga lo que diga su texto
           t.orden::text = ANY(%s) AS en_excel
    FROM ({SQL_ORDENES}) t
    LEFT JOIN LATERAL (
        SELECT BOOL_OR(metrologia) AS metrologia, BOOL_OR(plan_01) AS plan_01
        FROM posiciones
        WHERE plan = t.plan_mant_prev::text
          AND equipo IN ('', COALESCE(t.equipo::text, ''))
    ) p ON TRUE
), avisadas AS (
    -- Igual que WCM Preventivo: fin del trabajo y fecha en que se creo la
    -- ultima notificacion, sin contar las anuladas ni canceladas
    SELECT orden,
           LEFT(MAX(fecha_fin_ejecucion::text), 10) AS fin_trabajo,
           LEFT(MAX(creado_el::text), 10) AS fecha_notificada
    FROM public.notificaciones
    WHERE orden IN (SELECT orden FROM candidatas WHERE dice_metrologia OR dice_plan_01 OR en_excel)
      AND UPPER(TRIM(COALESCE(anulado::text, ''))) NOT IN ('X', '1', 'TRUE', 'SI', 'SÍ', 'S', 'Y')
      AND UPPER(TRIM(COALESCE(confirmacion_cancelada::text, ''))) NOT IN ('X', '1', 'TRUE', 'SI', 'SÍ', 'S', 'Y')
    GROUP BY orden
)
-- to_jsonb: si la tabla no tuviera la columna, queda en NULL
SELECT t.*, to_jsonb(u) ->> 'desc_ubicacion_tecnica' AS desc_ubicacion,
       a.orden IS NOT NULL AS notificada, a.fin_trabajo, a.fecha_notificada
FROM candidatas t
JOIN public.ordenes u ON u.orden = t.orden
LEFT JOIN avisadas a ON a.orden = t.orden
WHERE t.dice_metrologia OR t.dice_plan_01 OR t.en_excel
ORDER BY t.fecha_planificada, t.orden
"""


# =====================================================
# UTILIDADES
# =====================================================

def con_tablas(funcion):

    @wraps(funcion)
    def envoltura(*args, **kwargs):
        try:
            return funcion(*args, **kwargs)
        except psycopg.errors.UndefinedTable:
            return jsonify(
                ok=False,
                codigo="SIN_TABLAS",
                error="Falta ejecutar Backend/metrologia/tablas.sql en Neon."
            ), 503

    return envoltura


def validar_opcion(valor, nombre, opciones):
    if not isinstance(valor, str) or valor not in opciones:
        raise ValueError(f"'{nombre}' no es válido.")
    return valor


def validar_fecha(valor, nombre):
    if valor in (None, ""):
        return None
    try:
        return date.fromisoformat(valor)
    except (TypeError, ValueError):
        raise ValueError(f"'{nombre}' debe ser una fecha válida.") from None


def servicio_por_texto(texto):
    """Servicio segun la descripcion. Vacio si no se reconoce o si nombra varios."""
    limpio = unicodedata.normalize("NFD", texto).encode("ascii", "ignore").decode().upper()
    encontrados = [s for s, patron in PATRON_SERVICIO.items() if patron.search(limpio)]
    return encontrados[0] if len(encontrados) == 1 else ""


def clave_instrumento(orden):
    """El mismo plan y equipo es el mismo instrumento todos los meses."""
    if not orden["planMantPrev"]:
        return f"ORDEN|{orden['orden']}"
    return f"{orden['planMantPrev']}|{orden['equipo']}"


def certificado_json(fila):
    return dict(
        id=fila["id"],
        nombre=fila["nombre"],
        mime=fila["mime"],
        creado=fila["creado"].isoformat(),
    )


def quitar_validacion(cursor, orden):
    """Si cambian los certificados, hay que validarlos otra vez."""
    cursor.execute(
        """
        UPDATE public.metrologia_revisiones
        SET validado_por = '', validado_rol = '', validado_el = NULL, actualizado = now()
        WHERE orden = %s
        """,
        (orden,)
    )


# =====================================================
# CONSULTA
# =====================================================

def leer_registros(cursor):
    """Lo guardado en el portal, por instrumento y por orden."""

    cursor.execute("SELECT * FROM public.metrologia_instrumentos")
    instrumentos = {f["clave"]: f for f in cursor.fetchall()}

    cursor.execute("SELECT * FROM public.metrologia_revisiones")
    revisiones = {f["orden"]: f for f in cursor.fetchall()}

    # Sin el contenido: el archivo se pide aparte
    cursor.execute(
        "SELECT id, orden, nombre, mime, creado FROM public.metrologia_certificados ORDER BY id"
    )
    certificados = {}
    for f in cursor.fetchall():
        certificados.setdefault(f["orden"], []).append(certificado_json(f))

    return instrumentos, revisiones, certificados


def leer_fechas_excel(conexion):
    """Fecha de Calibración de cada OT en el Excel: cuando debía realizarse."""

    try:
        filas = conexion.execute(
            """
            SELECT orden, COALESCE(MIN(fecha_calibracion)::text, '') AS fecha
            FROM public.plan_calibracion
            WHERE orden IS NOT NULL
            GROUP BY orden
            """
        ).fetchall()
    except psycopg.errors.UndefinedTable:
        conexion.rollback()   # el Excel todavia no se ha cargado
        return {}

    return {f["orden"]: f["fecha"] for f in filas}


def armar_orden(orden, fila, fechas_excel, instrumentos, revisiones, certificados):

    clave = clave_instrumento(orden)
    i = instrumentos.get(clave, {})
    r = revisiones.get(orden["orden"], {})
    ubicacion = (fila["desc_ubicacion"] or "").strip()
    automatico = servicio_por_texto(ubicacion)
    ejecutada = orden["estadoOrden"] in ("ORDEN CERRADA", "ORDEN NOTIFICADA")
    fecha_excel = fechas_excel.get(orden["orden"], "")
    texto_fecha = lambda campo: r[campo].isoformat() if r.get(campo) else ""

    return dict(
        orden=orden["orden"],
        plan=orden["planMantPrev"],
        descripcion=orden["descripcion"],
        equipo=orden["equipo"],
        descripcionEquipo=orden["descripcionEquipo"],
        responsable=orden["responsable"],
        statusSAP=orden["statusSAP"],
        fechaPlan=fecha_excel or orden["fechaPlanilla"],   # la del Excel manda
        fechaPlanSAP=orden["fechaPlanilla"],
        fechaDelExcel=bool(fecha_excel),
        enExcel=fila["en_excel"],
        fechaReal=fila["fin_trabajo"] or (orden["fechaFin"] if ejecutada else ""),
        fechaNotificada=fila["fecha_notificada"] or "",
        ejecutada=ejecutada or bool(fila["fin_trabajo"]),
        notificada=fila["notificada"],
        estadoOrden=orden["estadoOrden"],
        exigida=fila["dice_plan_01"] or fila["en_excel"],   # PLAN 01xx o del Excel
        instrumento=clave,
        ubicacion=ubicacion,
        servicio=i.get("servicio") or automatico,   # lo elegido a mano manda
        servicioManual=i.get("servicio", ""),
        servicioAutomatico=automatico,
        calibracion=i.get("calibracion", ""),
        patron=i.get("patron", False),
        proveedor=i.get("proveedor", ""),
        enviado=texto_fecha("enviado"),
        retornado=texto_fecha("retornado"),
        observacion=r.get("observacion", ""),
        validadoPor=r.get("validado_por", ""),
        validadoRol=r.get("validado_rol", ""),
        validadoEl=texto_fecha("validado_el"),
        certificados=certificados.get(orden["orden"], []),
    )


@bp.get("/api/metrologia/consultar")
@proteger
def consultar():

    hoy = datetime.now(ZONA).date()

    with conectar() as conexion, conexion.cursor() as cursor:

        fechas_excel = leer_fechas_excel(conexion)
        cursor.execute(SQL_METROLOGIA, (list(fechas_excel), False))
        # procesar devuelve None si la orden esta borrada o cancelada
        procesadas = [(procesar(f, hoy, TOLERANCIA_DIAS), f) for f in cursor.fetchall()]
        ordenes = [(o, f) for o, f in procesadas if o]
        canceladas = [f["orden"] for o, f in procesadas if not o]

        # Sin las tablas del modulo, las ordenes de SAP se ven igual
        try:
            registros = leer_registros(cursor)
            sin_tablas = False
        except psycopg.errors.UndefinedTable:
            conexion.rollback()
            registros = {}, {}, {}
            sin_tablas = True

    return jsonify(
        ok=True,
        data=[armar_orden(o, f, fechas_excel, *registros) for o, f in ordenes],
        canceladas=canceladas,
        toleranciaDias=TOLERANCIA_DIAS,
        sinTablas=sin_tablas,
    )


# =====================================================
# REGISTRO DE LA ORDEN
# =====================================================

@bp.put("/api/metrologia/ordenes/<orden>")
@proteger
@con_tablas
def guardar(orden):

    orden = validar_orden(orden)
    datos = cuerpo()

    clave = validar_texto(datos.get("instrumento"), "instrumento", 200)
    if not clave:
        raise ValueError("Falta el instrumento de la orden.")

    servicio = validar_opcion(datos.get("servicio"), "servicio", SERVICIOS)
    calibracion = validar_opcion(datos.get("calibracion"), "calibración", CALIBRACIONES)
    externa = calibracion == "EXTERNA"
    patron = datos.get("patron") is True
    proveedor = validar_texto(datos.get("proveedor"), "proveedor", 120) if externa else ""

    enviado = validar_fecha(datos.get("enviado"), "fecha de envío") if externa else None
    retornado = validar_fecha(datos.get("retornado"), "fecha de retorno") if externa else None
    if enviado and retornado and retornado < enviado:
        raise ValueError("La fecha de retorno no puede ser anterior a la de envío.")

    observacion = validar_texto(datos.get("observacion"), "observación", 1000)
    validado_por = validar_texto(datos.get("validadoPor"), "validado por", 80)
    validado_rol = validar_opcion(datos.get("validadoRol"), "área que valida", ROLES | {""})
    if bool(validado_por) != bool(validado_rol):
        raise ValueError("Para validar indique el nombre y si es de Calidad o metrólogo.")

    with conectar() as conexion, conexion.cursor() as cursor:

        if validado_por:
            cursor.execute(
                "SELECT 1 FROM public.metrologia_certificados WHERE orden = %s LIMIT 1", (orden,)
            )
            if not cursor.fetchone():
                raise ValueError("Suba el certificado o la etiqueta antes de validar.")

        cursor.execute(
            """
            INSERT INTO public.metrologia_instrumentos
                (clave, servicio, calibracion, patron, proveedor)
            VALUES (%s, %s, %s, %s, %s)
            ON CONFLICT (clave) DO UPDATE SET
                servicio = EXCLUDED.servicio,
                calibracion = EXCLUDED.calibracion,
                patron = EXCLUDED.patron,
                proveedor = EXCLUDED.proveedor,
                actualizado = now()
            """,
            (clave, servicio, calibracion, patron, proveedor)
        )

        # La fecha de validacion solo cambia si cambia quien valida
        cursor.execute(
            """
            INSERT INTO public.metrologia_revisiones AS r
                (orden, enviado, retornado, observacion, validado_por, validado_rol, validado_el)
            VALUES (%(orden)s, %(enviado)s, %(retornado)s, %(observacion)s, %(por)s, %(rol)s,
                    CASE WHEN %(por)s::text <> '' THEN now() END)
            ON CONFLICT (orden) DO UPDATE SET
                enviado = EXCLUDED.enviado,
                retornado = EXCLUDED.retornado,
                observacion = EXCLUDED.observacion,
                validado_por = EXCLUDED.validado_por,
                validado_rol = EXCLUDED.validado_rol,
                validado_el = CASE
                    WHEN (r.validado_por, r.validado_rol) = (EXCLUDED.validado_por, EXCLUDED.validado_rol)
                    THEN r.validado_el ELSE EXCLUDED.validado_el END,
                actualizado = now()
            """,
            dict(orden=orden, enviado=enviado, retornado=retornado,
                 observacion=observacion, por=validado_por, rol=validado_rol)
        )

    return jsonify(ok=True)


# =====================================================
# CERTIFICADOS Y ETIQUETAS
# =====================================================

@bp.post("/api/metrologia/ordenes/<orden>/certificados")
@proteger
@con_tablas
def subir_certificado(orden):

    orden = validar_orden(orden)
    archivo = request.files.get("archivo")

    if not archivo:
        raise ValueError("No se recibió el archivo.")

    contenido = archivo.read(TAMANO_MAXIMO + 1)
    if len(contenido) > TAMANO_MAXIMO:
        raise ValueError("El archivo supera los 4 MB.")

    mime = tipo_archivo(contenido)
    nombre = validar_texto(archivo.filename or "certificado", "nombre", 200)

    with conectar() as conexion, conexion.cursor() as cursor:

        cursor.execute(
            "INSERT INTO public.metrologia_revisiones (orden) VALUES (%s) ON CONFLICT DO NOTHING",
            (orden,)
        )
        cursor.execute(
            """
            INSERT INTO public.metrologia_certificados (orden, nombre, mime, contenido)
            VALUES (%s, %s, %s, %s)
            RETURNING id, nombre, mime, creado
            """,
            (orden, nombre, mime, contenido)
        )
        fila = cursor.fetchone()
        quitar_validacion(cursor, orden)

    return jsonify(ok=True, data=certificado_json(fila)), 201


@bp.get("/api/metrologia/certificados/<int:id>")
@proteger
@con_tablas
def ver_certificado(id):

    with conectar() as conexion, conexion.cursor() as cursor:
        cursor.execute(
            "SELECT mime, contenido FROM public.metrologia_certificados WHERE id = %s", (id,)
        )
        fila = cursor.fetchone()

    if not fila:
        return jsonify(ok=False, error="El certificado no existe."), 404

    return Response(
        fila["contenido"],
        mimetype=fila["mime"],
        headers={"X-Content-Type-Options": "nosniff"}
    )


@bp.delete("/api/metrologia/certificados/<int:id>")
@proteger
@con_tablas
def eliminar_certificado(id):

    with conectar() as conexion, conexion.cursor() as cursor:
        cursor.execute(
            "DELETE FROM public.metrologia_certificados WHERE id = %s RETURNING orden", (id,)
        )
        fila = cursor.fetchone()
        if fila:
            quitar_validacion(cursor, fila["orden"])

    return jsonify(ok=True)
