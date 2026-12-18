import os
import psycopg
from psycopg.rows import dict_row
from flask import Blueprint, jsonify, request, current_app


bp = Blueprint("pendientes", __name__)

SQL_BASE = '''
SELECT id, area_trabajo, solicitante, descripcion, costo,
       prioridad, estado, fecha_creacion
FROM public.pendientes
'''


def procesar(r):
    row = dict(r) if not isinstance(r, dict) else r
    costo = row.get('costo')
    fecha = row.get('fecha_creacion')

    return dict(
        id=row.get('id'),
        area_trabajo=row.get('area_trabajo') or '',
        solicitante=row.get('solicitante') or '',
        descripcion=row.get('descripcion') or '',
        costo=float(costo) if costo is not None else None,
        prioridad=row.get('prioridad'),
        estado=row.get('estado'),
        fechaCreacion=fecha.isoformat() if hasattr(fecha, 'isoformat') else (str(fecha) if fecha else ''),
    )


@bp.get('/api/pendientes')
def listar_pendientes():
    # Filtros opcionales: /api/pendientes?estado=PENDIENTE&area=MECANICA&prioridad=ALTA
    filtros = []
    params = []

    for campo in ('area_trabajo','solicitante', 'estado', 'prioridad'):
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
            totalAproximado=sum(x['costo'] or 0 for x in data),
        )
    except Exception:
        current_app.logger.exception('Error consultando pendientes')
        return jsonify(ok=False, error='No se pudo consultar los pendientes. Revise la terminal de la API.'), 500

@bp.post('/api/pendientes')
def crear_pendiente():
    d = request.get_json(silent=True) or {}
    area_trabajo = (d.get('area_trabajo') or '').strip()
    solicitante = (d.get('solicitante') or '').strip()
    descripcion = (d.get('descripcion') or '').strip()
    prioridad = (d.get('prioridad') or 'MEDIA').upper()
    estado = (d.get('estado') or 'PENDIENTE').upper()

    if not area_trabajo or not descripcion or not solicitante:
        return jsonify(ok=False, error='El área, el solicitante y la descripción son obligatorios.'), 400
    if prioridad not in ('BAJA', 'MEDIA', 'ALTA', 'CRITICA'):
        return jsonify(ok=False, error='Prioridad no válida.'), 400
    if estado not in ('PENDIENTE', 'EN PROCESO', 'COMPLETADO', 'CANCELADO'):
        return jsonify(ok=False, error='Estado no válido.'), 400

    try:
        with psycopg.connect(os.environ['DATABASE_URL'], row_factory=dict_row, connect_timeout=15) as conn:
            with conn.cursor() as cur:
                cur.execute('''
                    INSERT INTO public.pendientes
                        (area_trabajo,solicitante, descripcion, costo,prioridad, estado)
                    VALUES (%s, %s, %s, %s, %s, %s)
                    RETURNING id, area_trabajo,solicitante, descripcion, costo,
                              prioridad, estado, fecha_creacion
                ''', (area_trabajo,solicitante, descripcion, d.get('costo'), prioridad, estado))
                fila = cur.fetchone()
        return jsonify(ok=True, data=procesar(fila)), 201
    except Exception:
        current_app.logger.exception('Error creando pendiente')
        return jsonify(ok=False, error='No se pudo guardar el pendiente.'), 500

@bp.put('/api/pendientes/<int:id>')
def modificar_pendiente(id):
    d = request.get_json(silent=True)

    if not isinstance(d, dict) or not d:
        return jsonify(
            ok=False,
            error='No se recibieron datos para actualizar.'
        ), 400

    try:
        with psycopg.connect(
            os.environ['DATABASE_URL'],
            row_factory=dict_row,
            connect_timeout=15
        ) as conn:
            with conn.cursor() as cur:

                # Buscar el pendiente
                cur.execute('''
                    SELECT *
                    FROM public.pendientes
                    WHERE id = %s
                ''', (id,))

                actual = cur.fetchone()

                if not actual:
                    return jsonify(
                        ok=False,
                        error='El pendiente no existe.'
                    ), 404

                # Mantener los valores actuales si no se envían
                area_trabajo = (
                    d.get('area_trabajo', actual['area_trabajo']) or ''
                ).strip()
                solicitante = (
                    d.get('solicitante', actual['solicitante']) or ''
                ).strip()

                descripcion = (
                    d.get('descripcion', actual['descripcion']) or ''
                ).strip()

                prioridad = str(
                    d.get('prioridad', actual['prioridad'])
                ).upper()

                estado = str(
                    d.get('estado', actual['estado'])
                ).upper()

                costo = d.get('costo', actual['costo'])

                # Validaciones
                if not area_trabajo or not descripcion:
                    return jsonify(
                        ok=False,
                        error='El área y la descripción son obligatorias.'
                    ), 400

                if prioridad not in ('BAJA', 'MEDIA', 'ALTA', 'CRITICA'):
                    return jsonify(
                        ok=False,
                        error='Prioridad no válida.'
                    ), 400

                if estado not in (
                    'PENDIENTE',
                    'EN PROCESO',
                    'COMPLETADO',
                    'CANCELADO'
                ):
                    return jsonify(
                        ok=False,
                        error='Estado no válido.'
                    ), 400

                # Actualizar registro
                cur.execute('''
                    UPDATE public.pendientes
                    SET
                        area_trabajo = %s,
                        solicitante = %s,
                        descripcion = %s,
                        costo = %s,
                        prioridad = %s,
                        estado = %s
                    WHERE id = %s
                    RETURNING *
                ''', (
                    area_trabajo,
                    solicitante,
                    descripcion,
                    costo,
                    prioridad,
                    estado,
                    id
                ))

                fila = cur.fetchone()

        return jsonify(
            ok=True,
            mensaje='Pendiente actualizado correctamente.',
            data=procesar(fila)
        ), 200

    except Exception:
        current_app.logger.exception('Error modificando pendiente')
        return jsonify(
            ok=False,
            error='No se pudo actualizar el pendiente.'
        ), 500

@bp.delete('/api/pendientes/<int:id>')
def eliminar_pendiente(id):
    try:
        with psycopg.connect(
            os.environ['DATABASE_URL'],
            row_factory=dict_row,
            connect_timeout=15
        ) as conn:
            with conn.cursor() as cur:

                cur.execute('''
                    DELETE FROM public.pendientes
                    WHERE id = %s
                    RETURNING id
                ''', (id,))

                fila = cur.fetchone()

                if not fila:
                    return jsonify(
                        ok=False,
                        error='El pendiente no existe.'
                    ), 404

        return jsonify(
            ok=True,
            mensaje='Pendiente eliminado correctamente.',
            id=fila['id']
        ), 200

    except Exception:
        current_app.logger.exception('Error eliminando pendiente')
        return jsonify(
            ok=False,
            error='No se pudo eliminar el pendiente.'
        ), 500