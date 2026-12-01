
from flask import Blueprint, jsonify, current_app
import pandas as pd
import psycopg
import os
import threading
from pathlib import Path


bp = Blueprint("iw28_actualizar", __name__)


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
    / "Avisos"
    / "IW28_AVISOS.xlsx"
)

# Evitar dos cargas simultaneas dentro del mismo proceso
bloqueo = threading.Lock()


# =====================================================
# 3. COLUMNAS IW28
# =====================================================

COLUMNAS = [
    "notificacion",
    "orden",
    "fecha_aviso",
    "ubicacion_tecnica",
    "descripcion",
    "descripcion_1",
    "descripcion_2",
    "status_sistema",
    "fecha_referencia",
    "fecha_referencia_cliente",
    "hora_creacion",
    "puesto_trabajo",
    "centro_coste",
    "prioridad",
    "autor_aviso",
    "plan_mantenimiento",
    "clase_aviso"
]


# =====================================================
# 4. CLASIFICAR PUESTO DE TRABAJO
# =====================================================

def clasificar_puesto_trabajo(valor):

    if pd.isna(valor):
        return None

    texto = str(valor).strip().upper()

    CLASIFICACION = {
        "E_MEC": "Mecánico",
        "E_ELE": "Eléctrico",
        "E_SOP": "Soplado",
        "E_ACM": "Calidad",
        "E_INS": "Infraestructura",
        "E_AUT": "Automatización",
        "E_IEF": "Instrumentación",
        "E_OPE": "Operativo"
    }

    for codigo, categoria in CLASIFICACION.items():

        if codigo in texto:
            return categoria

    return str(valor).strip()


# =====================================================
# 5. FUNCION PARA CARGAR EXCEL A NEON
# =====================================================

def actualizar_neon():

    if not archivo.exists():
        raise FileNotFoundError(
            f"No se encontro el Excel: {archivo}"
        )

    print("Leyendo Excel IW28...", flush=True)

    datos = pd.read_excel(archivo, dtype=str)

    # Validar cantidad de columnas
    if len(datos.columns) != len(COLUMNAS):
        raise ValueError(
            f"El Excel tiene {len(datos.columns)} columnas. "
            f"Se esperaban {len(COLUMNAS)}."
        )

    datos.columns = COLUMNAS

    # Clasificar puesto de trabajo
    datos["puesto_trabajo"] = (
        datos["puesto_trabajo"]
        .apply(clasificar_puesto_trabajo)
    )

    # Convertir fechas
    for columna in [
        "fecha_aviso",
        "fecha_referencia",
        "fecha_referencia_cliente"
    ]:

        datos[columna] = pd.to_datetime(
            datos[columna],
            dayfirst=True,
            format="mixed",
            errors="coerce"
        ).dt.date

    # Convertir horas
    datos["hora_creacion"] = pd.to_datetime(
        datos["hora_creacion"],
        format="mixed",
        errors="coerce"
    ).dt.time

    # Limpiar registros
    datos["notificacion"] = (
        datos["notificacion"].str.strip()
    )

    datos = datos.dropna(
        subset=["notificacion"]
    )

    datos = datos[
        datos["notificacion"] != ""
    ]

    # Eliminar duplicados
    datos = datos.drop_duplicates(
        subset=["notificacion"],
        keep="last"
    )

    # Convertir NaN a NULL
    datos = datos.astype(object).where(
        pd.notna(datos),
        None
    )

    registros = list(
        datos.itertuples(index=False, name=None)
    )

    if not registros:
        raise ValueError("El Excel no contiene avisos")

    # =================================================
    # PREPARAR CONSULTA SQL
    # =================================================

    columnas = ", ".join(COLUMNAS)

    valores = ", ".join(
        ["%s"] * len(COLUMNAS)
    )

    actualizar = ", ".join(
        f"{col} = EXCLUDED.{col}"
        for col in COLUMNAS
        if col != "notificacion"
    )

    comparar = " OR ".join(
        f"maintince.{col} IS DISTINCT FROM EXCLUDED.{col}"
        for col in COLUMNAS
        if col != "notificacion"
    )

    consulta = f"""
        INSERT INTO public.maintince ({columnas})
        VALUES ({valores})

        ON CONFLICT (notificacion)

        DO UPDATE SET
            {actualizar},
            fecha_actualizacion = NOW()

        WHERE {comparar}
    """

    # =================================================
    # CONECTAR A NEON
    # =================================================

    print("Conectando a Neon...", flush=True)

    with psycopg.connect(
        DATABASE_URL,
        connect_timeout=20
    ) as conexion:

        with conexion.cursor() as cursor:

            cursor.executemany(
                consulta,
                registros
            )

            modificados = cursor.rowcount

        conexion.commit()

    resultado = {
        "ok": True,
        "mensaje": "Sincronizacion completada",
        "procesados": len(registros),
        "insertados_actualizados": modificados,
        "sin_cambios": len(registros) - modificados
    }

    print(resultado, flush=True)

    return resultado


# =====================================================
# 6. API PARA VERIFICAR FUNCIONAMIENTO
# =====================================================

@bp.get("/api/iw28/estado")
def estado_iw28():

    return jsonify({
        "ok": True,
        "servicio": "API SAP IW28 - Neon",
        "estado": "Disponible",
        "excel_disponible": archivo.exists()
    })


# =====================================================
# 7. API PARA SOLICITAR ACTUALIZACION
# =====================================================

@bp.post("/api/iw28/actualizar")
def actualizar_iw28():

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
            "Error sincronizando IW28 con Neon"
        )

        return jsonify({
            "ok": False,
            "error": type(error).__name__,
            "mensaje": "Error durante la sincronizacion"
        }), 500

    finally:

        bloqueo.release()
