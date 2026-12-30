// =====================================================
// DATOS DE SAP DE UNA ORDEN
// =====================================================
// Lo usan el detalle de WCM Preventivo y el de Metrologia.
// fila = lo que devuelve cargarOrden en datos.js

const dato = (titulo, valor) => `<div><dt>${titulo}</dt><dd>${valor}</dd></div>`;

function pintarCabecera(fila) {
  const o = fila.orden;
  const p = fila.posicion;
  $('tituloOrden').textContent = `Orden ${o.orden}`;
  $('descripcionOrden').textContent = o.descripcion;
  $('ubicacionOrden').textContent = [`${o.descripcionEquipo} (${o.equipo})`, p?.ubicacion_tecnica, fila.linea].filter(Boolean).join(' · ');
  $('datosOrden').innerHTML =
    dato('Plan', esc(o.planMantPrev)) +
    dato('Clase', esc([o.claseOrden, p?.clase_actividad_pm].filter(Boolean).join(' · '))) +
    dato('Puesto', esc(o.responsable)) +
    dato('Estado', esc(o.estadoOrden.replace('ORDEN ', ''))) +
    dato('Estatus en SAP', esc(o.statusSAP || 'Sin dato')) +
    dato('Hoja de ruta', esc(fila.hojaRuta || '—')) +
    dato('Costo plan', dinero(o.costoPlan)) +
    dato('Costo real IW39', dinero(o.costoReal)) +
    dato('Costo calculado', dinero(fila.materiales.costo));
}

function pintarMateriales(fila) {
  const m = fila.materiales;
  $('avisoSalidas').textContent = TEXTO_SALIDAS[fila.salidas] || '';
  $('avisoSalidas').hidden = !TEXTO_SALIDAS[fila.salidas];
  $('tablaMateriales').innerHTML = m.lista.map(x => `<tr>
    <td>${esc(x.material)}</td><td>${esc(x.descripcion)}</td>
    <td>${x.insumo ? '<span class="pildora">Insumo básico</span>' : '<span class="pildora info">Repuesto</span>'}</td>
    <td class="num">${numero(x.cantidad, Number.isInteger(x.cantidad) ? 0 : 2)}</td>
    <td class="num">${numero(x.precio, 2)}</td><td class="num">${numero(x.costo, 2)}</td></tr>`).join('')
    || '<tr><td colspan="6">Esta orden no tiene salidas de almacén en MB51.</td></tr>';
  $('totalMateriales').textContent = numero(m.costo, 2);
  $('notaMateriales').textContent = m.sinPrecio
    ? `${plural(m.sinPrecio, 'material no tiene', 'materiales no tienen')} precio en MM60: el costo calculado queda por debajo del real.` : '';
}

function pintarProcedimientos(fila) {
  const lista = fila.actividades;
  $('tablaProcedimientos').innerHTML = lista?.map(a => `<tr>
    <td>${esc(a.operacion || '—')}</td><td>${esc(a.descripcion || 'Sin texto')}</td><td>${esc(a.puesto || '—')}</td>
    <td class="num">${a.horas == null ? esc(`${conComa(a.duracion)} ${a.unidad || '(sin unidad)'}`) : `${conComa(redondear(a.horas))} h`}</td></tr>`).join('')
    || `<tr><td colspan="4">${lista ? 'Esta orden no tiene procedimientos cargados de IW49N.' : 'No se pudieron consultar los procedimientos de IW49N.'}</td></tr>`;
}

function pintarNotificacion(fila) {
  const n = fila.notif;
  $('datosNotificacion').innerHTML =
    dato('Fecha plan', fechaCorta(fila.orden.fechaPlanilla)) +
    dato('Ejecución', fechaCorta(fila.fin)) +
    dato('Notificada', fechaCorta(n.creada)) +
    dato('Trabajo real', n.horas ? `${numero(n.horas, 1)} h` : '—');

  // SAP crea muchas notificaciones vacias por orden: solo se cuentan
  const conDatos = n.validas.filter(x => x.texto_notificacion || horasNotificacion(x));
  const vacias = n.validas.length - conDatos.length;

  $('textosNotificacion').innerHTML = (conDatos.map(x => `<blockquote class="cita">
    ${x.texto_notificacion ? `“${esc(x.texto_notificacion)}”` : 'Sin texto'}<br>
    <span class="nota">Notificación ${esc(x.notificacion)} · operación ${esc(x.operacion)} · ${esc(x.pto_trab_real || 'sin puesto')} · ${numero(horasNotificacion(x), 1)} h</span>
  </blockquote>`).join('')
    + (vacias ? `<p class="nota nota-pie">${plural(vacias, 'notificación', 'notificaciones')} sin texto ni horas.</p>` : ''))
    || '<p class="nota">No hay notificaciones válidas en IW47.</p>';
}
