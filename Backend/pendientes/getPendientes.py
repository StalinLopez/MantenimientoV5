import os
import psycopg
from psycopg.rows import dict_row
from flask import Blueprint, jsonify, request, current_app

bp = Blueprint("pendientes", __name__)

SQL_BASE = '''
SELECT id, area, descripcion, costo_aproximado, costo_real,
       prioridad, estado, fecha_creacion
FROM public.pendientes
'''


def procesar(r):
    costo_aprox = r['costo_aproximado']
    costo_real = r['costo_real']
    fecha = r['fecha_creacion']

    return dict(
        id=r['id'],
        area=r['area'] or '',
        descripcion=r['descripcion'] or '',
        costoAproximado=float(costo_aprox) if costo_aprox is not None else None,
        costoReal=float(costo_real) if costo_real is not None else None,
        prioridad=r['prioridad'],
        estado=r['estado'],
        fechaCreacion=fecha.isoformat() if fecha else '',
    )


@bp.get('/api/pendientes')
def listar_pendientes():
    # Filtros opcionales: /api/pendientes?estado=PENDIENTE&area=MECANICA&prioridad=ALTA
    filtros = []
    params = []

    for campo in ('area', 'estado', 'prioridad'):
        valor = request.args.get(campo)
        if valor:
            filtros.append(f"UPPER({campo}) = UPPER(%s)")
            params.append(valor.strip())

    where = f"WHERE {' AND '.join(filtros)}" if filtros else ''
    sql = f"{SQL_BASE} {where} ORDER BY fecha_creacion DESC, id DESC"

    try:
        with psycopg.connect(os.environ['DATABASE_URL'], row_factory=dict_row, connect_timeout=15) as conn:
            with conn.cursor() as cur:
                cur.execute(sql, params)
                rows = cur.fetchall()

        data = [procesar(r) for r in rows]
        return jsonify(
            ok=True,
            data=data,
            cantidad=len(data),
            totalAproximado=sum(x['costoAproximado'] or 0 for x in data),
            totalReal=sum(x['costoReal'] or 0 for x in data),
        )
    except Exception:
        current_app.logger.exception('Error consultando pendientes')
        return jsonify(ok=False, error='No se pudo consultar los pendientes. Revise la terminal de la API.'), 500