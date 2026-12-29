// =====================================================
// DETALLE DE UNA ORDEN DE METROLOGIA
// =====================================================

const numeroOrden = new URLSearchParams(location.search).get('orden') || '';

// Las ordenes sin plan no vienen en la consulta de preventivas
const traerTodasLasOrdenes = async () => (await pedirConCache('/api/ordenes/consultar')).data;

function pintarPuntos(o, explicacion, trabajo) {
  $('resultadoOrden').innerHTML = pildora(explicacion.general);
  $('listaPuntos').innerHTML = [...explicacion.puntos, ...trabajo].map(p => `<li>
    <div class="criterio-titulo"><strong>${p.nombre}</strong>${pildora(p.resultado)}</div>
    <p class="nota">${esc(p.texto)}</p>
    ${p.id === 'certificado' ? o.certificados.map(c =>
      `<a href="${API_BASE}/api/metrologia/certificados/${c.id}" target="_blank" rel="noopener">${esc(c.nombre)}</a>`).join('') : ''}
  </li>`).join('');
}

function pintarInstrumento(o) {
  $('datosInstrumento').innerHTML =
    dato('Servicio', SERVICIOS[o.servicio] || 'Sin asignar') +
    dato('Descripción en SAP', esc(o.ubicacion || '—')) +
    dato('Calibración', TIPOS_CALIBRACION[o.calibracion] || 'Sin asignar') +
    dato('Instrumento patrón', o.patron ? 'Sí' : 'No') +
    (o.calibracion === 'EXTERNA'
      ? dato('Proveedor', esc(o.proveedor || '—')) + dato('Envío', fechaCorta(o.enviado)) + dato('Retorno', fechaCorta(o.retornado)) : '') +
    (o.observacion ? dato('Observación', esc(o.observacion)) : '');
  $('enlaceRegistrar').href = `ordenes.html?registrar=${o.orden}`;
}

// Lo primero que se busca al abrir la orden: cuando debia hacerse y cuando se notifico
function pintarFechas(o) {
  $('datosOrden').insertAdjacentHTML('afterbegin',
    dato(o.fechaDelExcel ? 'Debía realizarse (Excel)' : 'Debía realizarse (SAP)', fechaCorta(o.fechaPlan)) +
    dato('Fecha de notificación', o.fechaNotificada ? fechaCorta(o.fechaNotificada) : 'Sin notificar'));
}

// Es informacion aparte: si falla, el detalle de la orden se ve igual
async function pintarPlanSemanal() {
  const { data } = await pedir('/api/metrologia/plan-semanal');
  const instrumentos = data.filter(i => i.ordenes.includes(numeroOrden));
  const otras = [...new Set(instrumentos.flatMap(i => i.ordenes))].filter(o => o !== numeroOrden);
  $('ordenesCompartidas').hidden = !otras.length;
  $('ordenesCompartidas').innerHTML = `En el Excel comparte estos instrumentos con ${
    otras.map(o => `<a href="orden.html?orden=${o}">${o}</a>`).join(', ')}.`;
  $('seccionPlan').hidden = !instrumentos.length;
  $('tablaPlan').innerHTML = instrumentos.map(i => `<tr>
    <td class="fuerte">${esc(i.codigo || '—')}</td><td>${esc(i.tipo || '—')}</td><td>${esc(i.maquina || '—')}</td>
    <td>${fechaCorta(i.fecha)}<small>Semana ${i.semana} de ${i.anio}</small></td><td>${fechaCorta(i.proxima)}</td>
    <td>${marcaExcel(i)}${i.observacion ? `<small>${esc(i.observacion)}</small>` : ''}</td></tr>`).join('');
}

iniciarPagina(async () => {
  if (new URLSearchParams(location.search).get('desde') === 'ordenes') {
    $('volver').href = 'ordenes.html?volver';
    $('volver').textContent = '← Volver a Órdenes y certificados';
  }
  if (!/^\d{1,20}$/.test(numeroOrden)) throw new Error('Falta el número de orden. Vuelva a Metrología y elija una.');

  const [metrologia, preventiva] = await Promise.all([
    pedir('/api/metrologia/consultar'),
    cargarOrden(numeroOrden, Almacen.parametros())
  ]);
  const tolerancia = metrologia.toleranciaDias;
  const hoy = hoyLocal();
  const [orden] = conEstado(metrologia.data.filter(o => o.orden === numeroOrden), tolerancia, hoy);
  if (!orden) throw new Error(`La orden ${numeroOrden} no está en el Excel del plan semanal o ya no está en IW39.`);

  const datos = preventiva || await cargarOrden(numeroOrden, Almacen.parametros(), traerTodasLasOrdenes);
  if (!datos) throw new Error(`La orden ${numeroOrden} ya no está en IW39.`);

  document.title = `Orden ${numeroOrden} | Metrología`;
  $('lastUpdate').textContent = fechaHora(datos.actualizado);
  pintarCabecera(datos.fila);
  pintarFechas(orden);
  pintarMateriales(datos.fila);
  pintarProcedimientos(datos.fila);
  pintarNotificacion(datos.fila);
  pintarPuntos(orden, explicarOrden(orden, { tolerancia, hoy }), explicarTrabajo(datos.fila));
  pintarInstrumento(orden);
  mostrarMensaje('');
  $('cuerpoOrden').hidden = false;
  pintarPlanSemanal().catch(console.error);
});
