
from flask import Blueprint, jsonify, current_app
import pandas as pd
import psycopg
from psycopg import sql
import os
import threading
import time
from pathlib import Path


bp = Blueprint("iw47_actualizar", __name__)


# =====================================================
# 1. CONEXION A NEON
# =====================================================
# El .env se carga una sola vez en Backend/app.py

DATABASE_URL = os.getenv("DATABASE_URL")

if not DATABASE_URL:
    raise ValueError("No se encontro DATABASE_URL")


# =====================================================
# 2. RUTA DEL EXCEL
# =====================================================

BASE = Path(__file__).resolve().parent

archivo = (
    BASE.parent
    / "Descarga_Informacion"
    / "Notificaciones"
    / "IW47_NOTIFICACIONES.xlsx"
)

# Evitar dos cargas simultaneas dentro del mismo proceso
bloqueo = threading.Lock()


# =====================================================
# 3. CAMPOS IW47
# =====================================================
# Encabezado original, nombre SQL y tipo PostgreSQL.

CAMPOS = [
    ('Orden', 'orden', 'TEXT'),
    ('Notificación', 'notificacion', 'TEXT'),
    ('Creado por', 'creado_por', 'TEXT'),
    ('Pto.trab.(plan)', 'puesto_trabajo_plan', 'TEXT'),
    ('Pto.trab.(real)', 'puesto_trabajo_real', 'TEXT'),
    ('Ubicac.técnica', 'ubicacion_tecnica', 'TEXT'),
    ('Estado sistema', 'estado_sistema', 'TEXT'),
    ('Trabajo real', 'trabajo_real', 'TEXT'),
    ('Un.trab.(real)', 'unidad_trabajo_real', 'TEXT'),
    ('Clase orden', 'clase_orden', 'TEXT'),
    ('Equipo', 'equipo', 'TEXT'),
    ('Texto notific.', 'texto_notificacion', 'TEXT'),
    ('Grado realizac.', 'grado_realizacion', 'TEXT'),
    ('Un.trab.(plan)', 'unidad_trabajo_plan', 'TEXT'),
    ('Trabajo (plan)', 'trabajo_plan', 'TEXT'),
    ('Notific.final', 'notificacion_final', 'TEXT'),
    ('Reserv.abiertas', 'reservas_abiertas', 'TEXT'),
    ('Criterio cálc.', 'criterio_calculo', 'TEXT'),
    ('Fecha contab.', 'fecha_contabilizacion', 'DATE'),
    ('Creado el', 'fecha_creacion', 'DATE'),
    ('Mot.desviac.', 'motivo_desviacion', 'TEXT'),
    ('Un.dur.real', 'unidad_duracion_real', 'TEXT'),
    ('Dur.real notif.', 'duracion_real_notificacion', 'TEXT'),
    ('Fecha fin de ejec.', 'fecha_fin_ejecucion', 'DATE'),
    ('Hora fin de ejecuc.', 'hora_fin_ejecucion', 'TIME'),
    ('Grupo planif.', 'grupo_planificacion', 'TEXT'),
    ('Fecha inicio ejec.', 'fecha_inicio_ejecucion', 'DATE'),
    ('Hora inic.ejecución', 'hora_inicio_ejecucion', 'TIME'),
    ('Centro planif.', 'centro_planificacion', 'TEXT'),
    ('Cl.act.(plan)', 'clase_actividad_plan', 'TEXT'),
    ('Cl.activ.(real)', 'clase_actividad_real', 'TEXT'),
    ('Sin activ.rest.', 'sin_actividad_restante', 'TEXT'),
    ('Mandante', 'mandante', 'TEXT'),
    ('Un.dur.restante', 'unidad_duracion_restante', 'TEXT'),
    ('Durac.rest.', 'duracion_restante', 'TEXT'),
    ('Un.trbjo rest.', 'unidad_trabajo_restante', 'TEXT'),
    ('Tbjo.restante', 'trabajo_restante', 'TEXT'),
    ('Fecha final', 'fecha_final', 'DATE'),
    ('Hora de fin', 'hora_fin', 'TIME'),
    ('Nº personal', 'numero_personal', 'TEXT'),
    ('Centro (plan)', 'centro_plan', 'TEXT'),
    ('Notif.estándar', 'notificacion_estandar', 'TEXT'),
    ('Anulado', 'anulado', 'TEXT'),
    ('Confirm.canc.', 'confirmacion_cancelada', 'TEXT'),
    ('Idioma', 'idioma', 'TEXT'),
    ('Suboperación', 'suboperacion', 'TEXT'),
    ('Operación', 'operacion', 'TEXT'),
    ('Centro (real)', 'centro_real', 'TEXT'),
]

COLUMNAS = [
    nombre for _, nombre, _ in CAMPOS
]

TABLA = sql.Identifier(
    "public",
    "notificaciones"
)


# =====================================================
# 4. FUNCION PARA CARGAR EXCEL A NEON
# =====================================================

def actualizar_neon():

    inicio = time.perf_counter()

    if not archivo.is_file():
        raise FileNotFoundError(
            f"No se encontro el Excel: {archivo}"
        )

    # =================================================
    # LEER SEGUNDA HOJA DEL EXCEL
    # =================================================

    print(
        "Leyendo segunda hoja IW47...",
        flush=True
    )

    datos = pd.read_excel(
        archivo,
        sheet_name=1,
        dtype=str,
        keep_default_na=False
    )

    # Limpiar encabezados
    datos.columns = [
        str(c).strip()
        for c in datos.columns
    ]

    esperadas = [
        original
        for original, _, _ in CAMPOS
    ]

    # Validar encabezados
    faltantes = [
        c for c in esperadas
        if c not in datos.columns
    ]

    if faltantes:
        raise ValueError(
            f"Faltan encabezados IW47: {faltantes}"
        )

    # Ordenar y renombrar columnas
    datos = datos[esperadas].copy()

    datos.columns = COLUMNAS

    # Limpiar espacios
    datos = datos.apply(
        lambda col: col.str.strip()
    )

    # Eliminar registros sin orden o notificacion
    datos = datos.loc[
        (datos["orden"] != "") &
        (datos["notificacion"] != "")
    ].copy()

    if datos.empty:
        raise ValueError(
            "No hay confirmaciones validas; "
            "se conserva la tabla anterior"
        )

    # =================================================
    # CONVERTIR FECHAS Y HORAS
    # =================================================

    for _, nombre, tipo in CAMPOS:

        if tipo == "DATE":

            datos[nombre] = pd.to_datetime(
                datos[nombre],
                dayfirst=True,
                format="mixed",
                errors="coerce"
            ).dt.date

        elif tipo == "TIME":

            datos[nombre] = pd.to_datetime(
                datos[nombre],
                format="mixed",
                errors="coerce"
            ).dt.time

    # Convertir valores vacios a NULL
    datos = (
        datos
        .replace("", None)
        .astype(object)
        .where(pd.notna(datos), None)
    )

    # =================================================
    # PREPARAR CONSULTAS SQL
    # =================================================

    columnas_sql = sql.SQL(", ").join(
        map(sql.Identifier, COLUMNAS)
    )

    definiciones = sql.SQL(", ").join(
        sql.SQL("{} {}").format(
            sql.Identifier(nombre),
            sql.SQL(tipo)
        )
        for _, nombre, tipo in CAMPOS
    )

    print(
        f"Cargando {len(datos)} registros a Neon...",
        flush=True
    )

    # =================================================
    # CONECTAR A NEON
    # =================================================

    with psycopg.connect(
        DATABASE_URL,
        connect_timeout=20
    ) as conexion:

        with conexion.cursor() as cursor:

            # Crear tabla si no existe
            cursor.execute(
                sql.SQL("""
                    CREATE TABLE IF NOT EXISTS {} (
                        {},
                        fecha_actualizacion TIMESTAMPTZ
                        NOT NULL DEFAULT NOW()
                    )
                """).format(
                    TABLA,
                    definiciones
                )
            )

            # Limpiar tabla dentro de la transaccion
            cursor.execute(
                sql.SQL(
                    "TRUNCATE TABLE {}"
                ).format(TABLA)
            )

            # Carga masiva mediante COPY
            with cursor.copy(
                sql.SQL(
                    "COPY {} ({}) FROM STDIN"
                ).format(
                    TABLA,
                    columnas_sql
                )
            ) as copia:

                for fila in datos.itertuples(
                    index=False,
                    name=None
                ):
                    copia.write_row(fila)

            # Crear indices
            cursor.execute(
                sql.SQL("""
                    CREATE INDEX IF NOT EXISTS
                    iw47_orden_idx
                    ON {} (orden)
                """).format(TABLA)
            )

            cursor.execute(
                sql.SQL("""
                    CREATE INDEX IF NOT EXISTS
                    iw47_notificacion_idx
                    ON {} (notificacion)
                """).format(TABLA)
            )

        conexion.commit()

    # =================================================
    # RESULTADO DE LA SINCRONIZACION
    # =================================================

    resultado = {
        "ok": True,
        "mensaje": "Sincronizacion IW47 completada",
        "procesados": len(datos),
        "segundos": round(
            time.perf_counter() - inicio,
            2
        )
    }

    print(resultado, flush=True)

    return resultado


# =====================================================
# 5. API PARA VERIFICAR FUNCIONAMIENTO
# =====================================================

@bp.get("/api/iw47/estado")
def estado_iw47():

    return jsonify({
        "ok": True,
        "servicio": "API SAP IW47 - Neon",
        "estado": "Disponible",
        "excel_disponible": archivo.is_file()
    })


# =====================================================
# 6. API PARA SOLICITAR ACTUALIZACION
# =====================================================

@bp.post("/api/iw47/actualizar")
def actualizar_iw47():

    if not bloqueo.acquire(blocking=False):

        return jsonify({
            "ok": False,
            "mensaje": "Ya existe una carga en proceso"
        }), 409

    try:

        resultado = actualizar_neon()

        return jsonify(resultado), 200

    except Exception as error:

        current_app.logger.exception(
            "Error sincronizando IW47 con Neon"
        )

        return jsonify({
            "ok": False,
            "error": type(error).__name__,
            "mensaje": "Error durante la sincronizacion"
        }), 500

    finally:

        bloqueo.release()
