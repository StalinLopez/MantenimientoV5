from pathlib import Path
import os
import re
from dotenv import load_dotenv
from flask import Flask, jsonify
from flask_cors import CORS

# Carga el .env solo en local (en Vercel las variables vienen del panel)
load_dotenv(Path(__file__).resolve().parent.parent / ".env", override=True)

from avisos.getAvisos import bp as avisos_bp
from ordenes.getOrdenes import bp as ordenes_bp
from avisos.getEstadoTiempo import bp as estado_tiempo_bp
#from Base_Datos.iw28_Update import bp as iw28_actualizar_bp
#from Base_Datos.iw39_Update import bp as iw39_actualizar_bp
#from Base_Datos.iw47_Update import bp as iw47_actualizar_bp


app = Flask(__name__)

FRONTEND_URL = os.getenv("FRONTEND_URL", "").strip().rstrip("/")

ALLOWED_ORIGINS = [
    "http://localhost:8000",
    "http://127.0.0.1:8000",
    re.compile(r"^https://mantenimientovfront(-[a-z0-9]+)*(-stalin9)?\.vercel\.app$"),
]
if FRONTEND_URL:
    ALLOWED_ORIGINS.append(FRONTEND_URL)

CORS(app, resources={r"/api/*": {
    "origins": ALLOWED_ORIGINS,
    "methods": ["GET", "OPTIONS"],
    "allow_headers": ["Content-Type"],
}})

@app.get("/api/estado")
def estado():
    return jsonify(ok=True, servicio="API Mantenimiento")

app.register_blueprint(avisos_bp)
app.register_blueprint(ordenes_bp)
app.register_blueprint(estado_tiempo_bp)
#app.register_blueprint(iw28_actualizar_bp)
#app.register_blueprint(iw39_actualizar_bp)
#app.register_blueprint(iw47_actualizar_bp)

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5002)