from pathlib import Path
import gzip
import os
import re
from dotenv import load_dotenv
from flask import Flask, jsonify, request
from flask_cors import CORS

# Carga el .env solo en local (en Vercel las variables vienen del panel)
load_dotenv(Path(__file__).resolve().parent.parent / ".env", override=True)

from avisos.getAvisos import bp as avisos_bp
from ordenes.getOrdenes import bp as ordenes_bp
from avisos.getEstadoTiempo import bp as estado_tiempo_bp
from pendientes.getPendientes import bp as pendientes_bp
from PlanMantenimiento.getPosiciones import bp as posiciones_bp
from PlanMantenimiento.getLlamadas import bp as llamadas_bp
from PlanMantenimiento.getHojasRuta import bp as hojas_ruta_bp
from notificaciones.getNotificaciones import bp as notificaciones_bp
from materiales.getMateriales import bp as materiales_bp
from materiales.getMovimientos import bp as movimientos_bp
from operaciones.getOperaciones import bp as operaciones_bp
from wcmPreventivo.getRevisiones import bp as wcm_preventivo_bp
from metrologia.getMetrologia import bp as metrologia_bp
from usuarios.getUsuarios import bp as usuarios_bp, proteger_api



app = Flask(__name__)

# Una o varias paginas permitidas, separadas por comas
FRONTEND_URLS = [
    url.strip().rstrip("/")
    for url in os.getenv("FRONTEND_URL", "").split(",") if url.strip()
]

ALLOWED_ORIGINS = [
    "http://localhost:8000",
    "http://127.0.0.1:8000",
    "http://localhost:5173",   # FrontEndReact en desarrollo
    re.compile(r"^https://mantenimientovfront(-[a-z0-9]+)*(-stalin9)?\.vercel\.app$"),
]
ALLOWED_ORIGINS.extend(FRONTEND_URLS)


def origen_permitido(origen):
    return any(
        o.match(origen) if isinstance(o, re.Pattern) else o == origen
        for o in ALLOWED_ORIGINS
    )


CORS(app, resources={r"/api/*": {
    "origins": ALLOWED_ORIGINS,
    "methods": ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    "allow_headers": ["Content-Type", "Authorization"],
}})

# Vercel rechaza respuestas de mas de 4.5 MB (ordenes pasa de 15 MB).
# El navegador descomprime solo: el JSON que recibe la pagina no cambia.
@app.after_request
def comprimir(respuesta):

    if (
        respuesta.mimetype == "application/json"
        and not respuesta.direct_passthrough
        and "Content-Encoding" not in respuesta.headers
        and request.accept_encodings["gzip"] > 0
        and len(respuesta.get_data()) > 100_000
    ):
        respuesta.set_data(gzip.compress(respuesta.get_data(), compresslevel=6))
        respuesta.headers["Content-Encoding"] = "gzip"
        respuesta.vary.add("Accept-Encoding")

    return respuesta

@app.get("/api/estado")
def estado():
    return jsonify(ok=True, servicio="API Mantenimiento")

app.register_blueprint(avisos_bp)
app.register_blueprint(ordenes_bp)
app.register_blueprint(estado_tiempo_bp)
app.register_blueprint(pendientes_bp)
app.register_blueprint(posiciones_bp)
app.register_blueprint(llamadas_bp)
app.register_blueprint(hojas_ruta_bp)
app.register_blueprint(notificaciones_bp)
app.register_blueprint(materiales_bp)
app.register_blueprint(movimientos_bp)
app.register_blueprint(operaciones_bp)
app.register_blueprint(wcm_preventivo_bp)
app.register_blueprint(metrologia_bp)
app.register_blueprint(usuarios_bp)

proteger_api(app, origen_permitido)

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5002)