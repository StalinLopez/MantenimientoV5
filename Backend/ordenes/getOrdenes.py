from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo
import os
import psycopg
from psycopg.rows import dict_row
from dotenv import load_dotenv
from flask import Flask, jsonify
from flask_cors import CORS

load_dotenv(Path(__file__).resolve().parents[2] / '.env', override=True)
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
SQL = '''
WITH o AS (
 SELECT DISTINCT ON (orden) * FROM public.ordenes
 WHERE orden IS NOT NULL AND TRIM(orden) NOT IN ('', '0', '0.0', '-')
 ORDER BY orden, fecha_actualizacion DESC NULLS LAST, fecha_modificacion DESC NULLS LAST, status_sistema, texto_breve
), n AS (
 SELECT DISTINCT ON (orden) orden, fecha_contabilizacion, texto_notificacion
 FROM public.notificaciones
 WHERE orden IS NOT NULL AND TRIM(orden) NOT IN ('', '0', '0.0', '-')
 AND UPPER(TRIM(COALESCE(anulado, ''))) NOT IN ('X','1','TRUE','SI','SÍ','S','Y')
 AND UPPER(TRIM(COALESCE(confirmacion_cancelada, ''))) NOT IN ('X','1','TRUE','SI','SÍ','S','Y')
 ORDER BY orden, fecha_contabilizacion DESC NULLS LAST, fecha_fin_ejecucion DESC NULLS LAST,
 hora_fin_ejecucion DESC NULLS LAST, notificacion DESC NULLS LAST, texto_notificacion DESC NULLS LAST
)
SELECT o.orden, o.status_sistema, o.puesto_trabajo_responsable, o.equipo,
 o.descripcion_equipo, o.texto_breve, o.fecha_planificada, o.coste_total_plan,
 o.coste_total_real, o.fecha_actualizacion, n.orden AS orden_iw47,
 n.fecha_contabilizacion, n.texto_notificacion
FROM o LEFT JOIN n ON n.orden = o.orden
ORDER BY o.fecha_planificada DESC NULLS LAST, o.orden
'''

def procesar(r):
    status = (r['status_sistema'] or '').upper().split()
    estado = 'ORDEN CERRADA' if set(status) & {'CTEC','CERR','CERRAD','TECO','CLSD'} else ('ORDEN ABIERTA' if status else 'REVISAR')
    fecha, contab = r['fecha_planificada'], r['fecha_contabilizacion']
    dias = (contab-fecha).days if fecha and contab else None
    tiempo = 'POR NOTIFICAR' if not contab else ('REVISAR' if dias is None or dias < 0 else ('DENTRO DE TIEMPO' if dias <= 3 else 'FUERA DE TIEMPO'))
    return dict(orden=r['orden'], estadoOrden=estado, estadoTiempo=tiempo, statusSAP=r['status_sistema'] or '', responsable=r['puesto_trabajo_responsable'] or 'SIN RESPONSABLE', equipo=r['equipo'] or '', descripcionEquipo=r['descripcion_equipo'] or '', descripcion=r['texto_breve'] or '', fechaPlanilla=fecha.isoformat() if fecha else '', fechaContab=contab.isoformat() if contab else '', costoPlan=float(r['coste_total_plan']) if r['coste_total_plan'] is not None else None, costoReal=float(r['coste_total_real']) if r['coste_total_real'] is not None else None, textoNotificacion=r['texto_notificacion'] or '', dias=dias, existeIW47=r['orden_iw47'] is not None)

@app.get('/api/estado')
def estado():
    return jsonify(ok=True, servicio='Control de órdenes')

@app.get('/api/ordenes/consultar')
def consultar():
    try:
        with psycopg.connect(os.environ['DATABASE_URL'], row_factory=dict_row, connect_timeout=15) as conn:
            with conn.cursor() as cur:
                cur.execute(SQL)
                rows = cur.fetchall()
        data = [procesar(r) for r in rows]
        return jsonify(ok=True, data=data, cantidadOrdenes=len(data), coincidenciasIW47=sum(x['existeIW47'] for x in data), lastUpdate=datetime.now(ZoneInfo('America/Guayaquil')).isoformat())
    except Exception:
        app.logger.exception('Error consultando órdenes')
        return jsonify(ok=False, error='No se pudo consultar Neon. Revise la terminal de la API.'), 500

if __name__ == '__main__':
    app.run(host='127.0.0.1', port=5006, debug=False)
