from flask import Blueprint, jsonify, current_app
from psycopg.rows import dict_row
import psycopg
import os
import hashlib
import json
from datetime import datetime, date, time
from collections import Counter
from zoneinfo import ZoneInfo


bp = Blueprint("estado_tiempo", __name__)

# =====================================================
# 1. CONEXION A NEON
# =====================================================
# El .env se carga una sola vez en Backend/app.py

DATABASE_URL = os.getenv("DATABASE_URL")

if not DATABASE_URL:
    raise ValueError("No se encontro DATABASE_URL")
PLAZOS = {'ZS': 24, 'ZA': 72}

ZONA = ZoneInfo('America/Guayaquil')

# Status de la orden con el trabajo terminado (los mismos de Control Órdenes)
ORDEN_EJECUTADA = {'NOTI', 'CTEC', 'CERR'}

# IW28 es la tabla principal. Cada lateral devuelve como máximo una fila.
CONSULTA = '''
SELECT a.notificacion, a.orden, a.clase_aviso,
       a.fecha_aviso, a.hora_creacion, a.status_sistema,
       a.descripcion, a.descripcion_1, a.descripcion_2,
       o.status_sistema AS estado_orden,
       o.coste_total_real,
       (f.orden IS NOT NULL) AS notificacion_final,
       n.fecha_fin_ejecucion, n.hora_fin_ejecucion,
       n.fecha_contabilizacion, n.texto_notificacion
FROM public.avisos AS a
LEFT JOIN LATERAL (
    SELECT o.status_sistema, o.coste_total_real
    FROM public.ordenes AS o
    WHERE o.orden = a.orden
    ORDER BY o.fecha_actualizacion DESC NULLS LAST,
             o.status_sistema, o.coste_total_real
    LIMIT 1
) AS o ON TRUE
LEFT JOIN LATERAL (
    SELECT n.fecha_fin_ejecucion, n.hora_fin_ejecucion,
           n.fecha_contabilizacion, n.texto_notificacion
    FROM public.notificaciones AS n
    WHERE n.orden = a.orden
      AND n.fecha_fin_ejecucion IS NOT NULL
      AND n.hora_fin_ejecucion IS NOT NULL
      AND UPPER(TRIM(COALESCE(n.anulado::text, ''))) NOT IN ('X', '1', 'TRUE', 'SI', 'SÍ', 'S', 'Y')
      AND UPPER(TRIM(COALESCE(n.confirmacion_cancelada::text, ''))) NOT IN ('X', '1', 'TRUE', 'SI', 'SÍ', 'S', 'Y')
    ORDER BY n.fecha_fin_ejecucion DESC,
             n.hora_fin_ejecucion DESC,
             n.fecha_contabilizacion DESC NULLS LAST,
             n.notificacion DESC NULLS LAST,
             n.texto_notificacion DESC NULLS LAST
    LIMIT 1
) AS n ON TRUE
LEFT JOIN (
    SELECT DISTINCT orden
    FROM public.notificaciones
    WHERE UPPER(TRIM(COALESCE(notificacion_final::text, ''))) IN ('X', '1', 'TRUE', 'SI', 'SÍ', 'S', 'Y')
      AND UPPER(TRIM(COALESCE(anulado::text, ''))) NOT IN ('X', '1', 'TRUE', 'SI', 'SÍ', 'S', 'Y')
      AND UPPER(TRIM(COALESCE(confirmacion_cancelada::text, ''))) NOT IN ('X', '1', 'TRUE', 'SI', 'SÍ', 'S', 'Y')
      AND TRIM(orden) NOT IN ('', '0', '0.0', '-')
) AS f ON f.orden = a.orden
ORDER BY a.fecha_aviso ASC NULLS LAST, a.notificacion
'''

def texto(valor):
    return '' if valor is None else str(valor).strip()

def convertir_fecha(valor):
    if isinstance(valor, datetime):
        return valor.date()
    if isinstance(valor, date):
        return valor
    for formato in ('%Y-%m-%d', '%d/%m/%Y', '%d.%m.%Y', '%d-%m-%Y'):
        try:
            return datetime.strptime(texto(valor), formato).date()
        except ValueError:
            pass
    return None

def convertir_hora(valor):
    if isinstance(valor, datetime):
        return valor.time().replace(tzinfo=None)
 
    if isinstance(valor, time):
        return valor.replace(tzinfo=None)
 
    try:
        return time.fromisoformat(
            texto(valor)
        ).replace(tzinfo=None)
    except (ValueError, TypeError):
        return None

def esta_atendido(fila):
    """El aviso esta cerrado en SAP, o su orden esta notificada o cerrada.

    Tener una orden no basta: el trabajo puede estar sin hacer.
    """
    status_aviso = set(texto(fila.get('status_sistema')).upper().split())
    status_orden = set(texto(fila.get('estado_orden')).upper().split())

    return (
        'MECE' in status_aviso
        or bool(status_orden & ORDEN_EJECUTADA)
        or bool(fila.get('notificacion_final'))
    )


def horas_entre(inicio, fin):
    return (fin - inicio).total_seconds() / 3600


def calcular_estado_tiempo(fila, atendido, ahora):
    """Devuelve (estado, horas hasta terminar el trabajo, horas que lleva abierto)"""

    # 1. Plazo segun la clase de aviso
    limite = PLAZOS.get(texto(fila.get('clase_aviso')).upper())

    fi = convertir_fecha(fila.get('fecha_aviso'))
    hi = convertir_hora(fila.get('hora_creacion'))
    creado = datetime.combine(fi, hi) if fi and hi else None

    abierto = horas_entre(creado, ahora) if creado and not atendido else None

    # Si no es ZS ni ZA
    if limite is None:
        return 'MAL INGRESADA FORMATO ANTERIOR T1-T6', None, abierto

    # 2. Sin la fecha y hora del aviso no se puede medir
    if creado is None:
        return 'REVISAR', None, None

    # 3. Aun sin atender: se compara con la hora actual
    if not atendido:
        return ('VENCIDO' if abierto > limite else 'PENDIENTE DE EJECUCIÓN'), None, abierto

    # 4. Atendido: se mide hasta el fin del trabajo notificado en IW47
    ff = convertir_fecha(fila.get('fecha_fin_ejecucion'))
    hf = convertir_hora(fila.get('hora_fin_ejecucion'))

    if ff is None or hf is None:
        return 'REVISAR', None, None

    horas = horas_entre(creado, datetime.combine(ff, hf))

    # Horas negativas: el aviso se registro despues de hacer el trabajo
    return ('DENTRO DE TIEMPO' if horas <= limite else 'FUERA DE TIEMPO'), horas, None

def procesar_aviso(fila, ahora):
    atendido = esta_atendido(fila)
    estado, horas, abierto = calcular_estado_tiempo(fila, atendido, ahora)
    clase = texto(fila.get('clase_aviso')).upper()
    fecha = convertir_fecha(fila.get('fecha_contabilizacion'))
    return {
        'notificacion': texto(fila['notificacion']),
        'orden': texto(fila['orden']) or None,
        'clasificacion': {'ZS': 'Emergente', 'ZA': 'Correctivo'}.get(clase, 'Otros avisos'),
        'horasPermitidas': PLAZOS.get(clase),
        'horasTranscurridas': round(horas, 4) if horas is not None else None,
        'dias': round(horas / 24, 4) if horas is not None else None,
        'atendido': atendido,
        'horasAbierto': round(abierto, 4) if abierto is not None else None,
        'estadoTiempo': estado,
        'estadoSAPOrden': fila['estado_orden'],
        'costoReal': float(fila['coste_total_real']) if fila['coste_total_real'] is not None else None,
        'fechaContab': fecha.strftime('%d/%m/%Y') if fecha else '',
        'textoNotificacion': texto(fila['texto_notificacion'])
    }


@bp.get('/api/avisos/estado-tiempo')
def consultar_estado_tiempo():
    try:
        if not DATABASE_URL:
            raise ValueError('No se encontro DATABASE_URL')
        ahora = datetime.now(ZONA).replace(tzinfo=None)
        with psycopg.connect(DATABASE_URL, connect_timeout=20, row_factory=dict_row) as conexion:
            with conexion.cursor() as cursor:
                cursor.execute(CONSULTA)
                datos = [procesar_aviso(fila, ahora) for fila in cursor.fetchall()]
        conteo = Counter(a['estadoTiempo'] for a in datos)
        total = len(datos)
        evaluados = conteo['DENTRO DE TIEMPO'] + conteo['FUERA DE TIEMPO'] + conteo['VENCIDO']
        indicadores = {
            'total_avisos': total,
            'dentro_tiempo': conteo['DENTRO DE TIEMPO'],
            'fuera_tiempo': conteo['FUERA DE TIEMPO'],
            'vencido': conteo['VENCIDO'],
            'pendiente_ejecucion': conteo['PENDIENTE DE EJECUCIÓN'],
            'revisar': conteo['REVISAR'],
            'porcentaje_cumplimiento_evaluados': round(100 * conteo['DENTRO DE TIEMPO'] / evaluados, 2) if evaluados else None
        }
        print(indicadores, flush=True)
        return jsonify(ok=True, indicadores=indicadores, data=datos)
    except Exception as error:
        current_app.logger.exception('Error consultando estado de tiempo')
        return jsonify(ok=False, error=type(error).__name__, mensaje='Error consultando Neon; revisar terminal del servidor'), 500

