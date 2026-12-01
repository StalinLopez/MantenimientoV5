# -*- coding: utf-8 -*-
from flask import Flask, jsonify
from flask_cors import CORS
from psycopg.rows import dict_row
from pathlib import Path
from dotenv import load_dotenv
from datetime import datetime, date, time
from collections import Counter
import os
import psycopg

app = Flask(__name__)
FRONTEND_URL = os.getenv("FRONTEND_URL", "").strip().rstrip("/")

ALLOWED_ORIGINS = [
    "http://localhost:8000",
    "http://127.0.0.1:8000"
]

if FRONTEND_URL:
    ALLOWED_ORIGINS.append(FRONTEND_URL)

CORS(app, resources={
    r"/api/*": {
        "origins": ALLOWED_ORIGINS,
        "methods": ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        "allow_headers": ["Content-Type", "Authorization"]
    }
})
app.json.ensure_ascii = False
app.json.sort_keys = False

BASE = Path(__file__).resolve().parents[2]
load_dotenv(BASE / '.env', override=True)
DATABASE_URL = os.getenv('DATABASE_URL')
PLAZOS = {'ZS': 24, 'ZA': 72}
ESTADOS = ['DENTRO DE TIEMPO', 'FUERA DE TIEMPO', 'POR NOTIFICAR', 'PENDIENTE DE EJECUCIÓN', 'REVISAR', 'NO APLICA']

# IW28 es la tabla principal. Cada lateral devuelve como máximo una fila.
CONSULTA = '''
SELECT a.notificacion, a.orden, a.clase_aviso,
       a.fecha_aviso, a.hora_creacion,
       a.descripcion, a.descripcion_1, a.descripcion_2,
       o.status_sistema AS estado_orden,
       o.coste_total_real,
       n.fecha_fin_ejecucion, n.hora_fin_ejecucion,
       n.fecha_contabilizacion, n.texto_notificacion
FROM public.maintince AS a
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
        return valor.time()
    if isinstance(valor, time):
        return valor
    try:
        return time.fromisoformat(texto(valor))
    except ValueError:
        return None

def calcular_estado_tiempo(fila):
    if any(not texto(fila.get(c)) for c in ('descripcion', 'descripcion_1', 'descripcion_2')):
        return 'POR NOTIFICAR', None
    limite = PLAZOS.get(texto(fila.get('clase_aviso')).upper())
    if limite is None:
        return 'NO APLICA', None
    fi = convertir_fecha(fila.get('fecha_aviso'))
    hi = convertir_hora(fila.get('hora_creacion'))
    ff = convertir_fecha(fila.get('fecha_fin_ejecucion'))
    hf = convertir_hora(fila.get('hora_fin_ejecucion'))
    if fi is None or hi is None:
        return 'REVISAR', None
    if ff is None or hf is None:
        return 'PENDIENTE DE EJECUCIÓN', None
    horas = (datetime.combine(ff, hf) - datetime.combine(fi, hi)).total_seconds() / 3600
    if horas < 0:
        return 'REVISAR', None
    return ('DENTRO DE TIEMPO' if horas <= limite else 'FUERA DE TIEMPO'), horas

def procesar_aviso(fila):
    estado, horas = calcular_estado_tiempo(fila)
    clase = texto(fila.get('clase_aviso')).upper()
    fecha = convertir_fecha(fila.get('fecha_contabilizacion'))
    return {
        'notificacion': texto(fila['notificacion']),
        'orden': texto(fila['orden']) or None,
        'clasificacion': {'ZS': 'Emergente', 'ZA': 'Correctivo'}.get(clase, 'Otros avisos'),
        'horasPermitidas': PLAZOS.get(clase),
        'horasTranscurridas': round(horas, 4) if horas is not None else None,
        'dias': round(horas / 24, 4) if horas is not None else None,
        'estadoTiempo': estado,
        'estadoSAPOrden': fila['estado_orden'],
        'costoReal': float(fila['coste_total_real']) if fila['coste_total_real'] is not None else None,
        'fechaContab': fecha.strftime('%d/%m/%Y') if fecha else '',
        'textoNotificacion': texto(fila['texto_notificacion'])
    }

@app.get('/api/estado')
def estado():
    return jsonify(ok=True, servicio='API Estado Tiempo IW28-IW39-IW47')

@app.get('/api/avisos/estado-tiempo')
def consultar_estado_tiempo():
    try:
        if not DATABASE_URL:
            raise ValueError('No se encontro DATABASE_URL')
        with psycopg.connect(DATABASE_URL, connect_timeout=20, row_factory=dict_row) as conexion:
            with conexion.cursor() as cursor:
                cursor.execute(CONSULTA)
                datos = [procesar_aviso(fila) for fila in cursor.fetchall()]
        conteo = Counter(a['estadoTiempo'] for a in datos)
        total = len(datos)
        evaluados = conteo['DENTRO DE TIEMPO'] + conteo['FUERA DE TIEMPO']
        indicadores = {
            'total_avisos': total,
            'dentro_tiempo': conteo['DENTRO DE TIEMPO'],
            'fuera_tiempo': conteo['FUERA DE TIEMPO'],
            'por_notificar': conteo['POR NOTIFICAR'],
            'pendiente_ejecucion': conteo['PENDIENTE DE EJECUCIÓN'],
            'revisar': conteo['REVISAR'],
            'no_aplica': conteo['NO APLICA'],
            'porcentaje_cumplimiento_evaluados': round(100 * conteo['DENTRO DE TIEMPO'] / evaluados, 2) if evaluados else None
        }
        print(indicadores, flush=True)
        return jsonify(ok=True, indicadores=indicadores, data=datos)
    except Exception as error:
        app.logger.exception('Error consultando estado de tiempo')
        return jsonify(ok=False, error=type(error).__name__, mensaje='Error consultando Neon; revisar terminal del servidor'), 500

if __name__ == '__main__':
    if not DATABASE_URL:
        raise ValueError('No se encontro DATABASE_URL en .env')
    print('API ESTADO TIEMPO - NEON | Puerto 5005')
    app.run(host='127.0.0.1', port=5005, debug=False, threaded=True, use_reloader=False)
