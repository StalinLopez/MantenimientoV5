// =====================================================
// PAGINA ORDENES Y CERTIFICADOS DE METROLOGIA
// =====================================================

let ordenes = [];     // PLAN 01xx y las del Excel: las que exige el criterio
let otras = [];       // otros planes de metrologia: se muestran aparte
let toleranciaDias = 0;
let sinTablas = false;
let abierta = null;   // orden abierta en el registro

const porServicio = o => SERVICIOS[o.servicio] || 'Sin asignar';

const filtroFecha = crearFiltroFecha({ mes: $('filtroMes'), dia: $('filtroDia'), alCambiar: pintar });
const delPeriodo = () => ordenes.filter(o => filtroFecha.acepta(o.fechaPlan));

async function cargar() {
  const json = await pedir('/api/metrologia/consultar');
  const todas = conEstado(json.data, json.toleranciaDias, hoyLocal());
  ordenes = todas.filter(o => o.exigida);
  otras = todas.filter(o => !o.exigida);
  toleranciaDias = json.toleranciaDias;
  sinTablas = json.sinTablas;
  $('avisoTablas').hidden = !sinTablas;
}


// ---------- Resultado del periodo ----------

function pintar() {
  const lista = delPeriodo();
  const r = evaluarMetrologia(lista);

  pintarResumenEstado($('resumenEstado'), etiquetasOrdenes(lista, {
    vencida: o => estadoDe(o).id === 'vencida',
    nota: r.pendientes ? `${numero(r.pendientes)} aún en plazo` : 'Ninguna pendiente en plazo'
  }));
  $('kCumplimiento').textContent = r.cumplimiento == null ? '—' : `${numero(Math.floor(r.cumplimiento * 1000) / 10, 1)} %`;
  $('kEnFecha').textContent = r.exigibles
    ? `${r.enFecha} de ${r.exigibles}, con ${plural(toleranciaDias, 'día', 'días')} para ejecutar y notificar`
    : 'Aún no hay calibraciones que evaluar';
  $('kFuera').textContent = numero(r.exigibles - r.enFecha);
  $('kFueraDetalle').textContent = [
    r.tarde && `${plural(r.tarde, 'ejecutada', 'ejecutadas')} tarde`,
    r.notificadasTarde && `${plural(r.notificadasTarde, 'notificada', 'notificadas')} tarde`,
    r.sinNotificar && `${r.sinNotificar} sin notificar`,
    r.vencidas && plural(r.vencidas, 'vencida', 'vencidas'),
    r.sinFecha && `${r.sinFecha} sin alguna fecha`].filter(Boolean).join(' · ');

  pintarEvidencias(r);
  pintarServicios(lista);
  pintarExternas();
  pintarOrdenes();
  pintarOtras();
}

function pintarEvidencias(r) {
  const deEjecutadas = n => r.ejecutadas ? `${n} de ${plural(r.ejecutadas, 'calibración ejecutada', 'calibraciones ejecutadas')}` : 'Aún no hay calibraciones ejecutadas';
  const evidencias = [
    ['Plan de mantenimiento de metrología', r.evidencias.plan, `${r.conPlan} de ${plural(r.total, 'orden viene', 'órdenes vienen')} de un plan de SAP`],
    ['Certificados y etiquetas de calibración', r.evidencias.certificados, deEjecutadas(r.conCertificado)],
    ['Validación de Calidad o metrólogo', r.evidencias.validacion, deEjecutadas(r.validadas)]
  ];
  $('listaEvidencias').innerHTML = evidencias.map(([nombre, completa, detalle]) => `<li>
    <div><span class="fuerte">${nombre}</span><p class="nota">${detalle}</p></div>
    ${pildora(completa ? { clase: 'ok', texto: 'Completa' } : { clase: 'bajo', texto: 'Falta' })}</li>`).join('');
}

function pintarServicios(lista) {
  const grupos = agrupar(lista, o => o.servicio);
  // Los cinco del checklist salen siempre: si uno no tiene plan, se nota
  const claves = [...SERVICIOS_CHECKLIST, ...['OTRO', ''].filter(s => grupos.has(s))];
  $('tablaServicios').innerHTML = claves.map(s => {
    const r = evaluarMetrologia(grupos.get(s) || []);
    return `<tr><td class="fuerte">${SERVICIOS[s] || 'Sin asignar'}</td>` + (r.total
      ? `<td class="num">${r.total}</td><td class="num">${r.enFecha} de ${r.exigibles}</td>
         <td class="num">${r.conCertificado} de ${r.ejecutadas}</td><td class="num">${r.validadas} de ${r.ejecutadas}</td>`
      : '<td class="nota num" colspan="4">Sin calibraciones en el período</td>') + '</tr>';
  }).join('');
}

// No depende del mes elegido: sirve para anticiparse
function pintarExternas() {
  const hoy = hoyLocal();
  const lista = externasPorCoordinar(ordenes, hoy);
  $('seccionExternas').hidden = !lista.length;
  $('listaExternas').innerHTML = lista.map(o => `<li>
    <div><button class="btn-texto enlace" type="button" data-orden="${esc(o.orden)}">${esc(o.descripcion || o.orden)}</button>
      <p class="nota">Planificada ${fechaCorta(o.fechaPlan)} · ${esc(o.proveedor || 'Sin proveedor')}</p></div>
    ${pildora(etapaExterna(o, hoy))}</li>`).join('');
}


// ---------- Tabla de ordenes ----------

const rutaOrden = o => `orden.html?orden=${encodeURIComponent(o.orden)}&desde=ordenes`;
const enlaceOrden = o => `<a href="${rutaOrden(o)}">${esc(o.orden)}</a>`;

function pildoraCertificado(o) {
  if (o.validadoPor) return pildora({ clase: 'ok', texto: 'Validado' });
  if (o.certificados.length) return pildora({ clase: 'medio', texto: 'Por validar' });
  return pildora(estaEjecutada(o) ? { clase: 'bajo', texto: 'Falta' } : { clase: '', texto: 'Aún no' });
}

function pintarOrdenes() {
  recordarFiltros();
  const servicio = $('filtroServicio').value;
  const calibracion = $('filtroCalibracion').value;
  const estado = $('filtroEstado').value;
  const texto = normalizar($('filtroTexto').value);
  const base = delPeriodo();
  const cumple = (elegido, valor) => !elegido || (elegido === 'SIN' ? !valor : valor === elegido);

  const lista = base.filter(o => cumple(servicio, o.servicio) && cumple(calibracion, o.calibracion)
    && (!estado || estadoDe(o).id === estado)
    && normalizar(`${o.orden} ${o.plan} ${o.descripcion} ${o.equipo} ${o.descripcionEquipo} ${o.ubicacion} ${o.proveedor}`).includes(texto));

  $('tablaOrdenes').innerHTML = lista.map(o => `<tr>
    <td class="fuerte">${enlaceOrden(o)}<small>${o.plan ? `Plan ${esc(o.plan)}` : 'Sin plan'}</small></td>
    <td>${esc(o.descripcion)}<small>${esc([o.equipo, o.descripcionEquipo].filter(Boolean).join(' · '))}</small></td>
    <td>${porServicio(o)}<small>${esc(o.ubicacion)}</small></td>
    <td>${TIPOS_CALIBRACION[o.calibracion] || 'Sin asignar'}${o.patron ? '<small>Patrón</small>' : ''}</td>
    <td>${fechaCorta(o.fechaPlan)}</td>
    <td>${fechaCorta(o.fechaReal)}${o.fechaNotificada ? `<small>Notificada ${fechaCorta(o.fechaNotificada)}</small>` : ''}</td>
    <td>${pildora(estadoDe(o))}</td>
    <td>${pildoraCertificado(o)}</td>
    <td><div class="acciones-fila">
      <a class="btn btn-archivo enlace-boton" href="${rutaOrden(o)}" aria-label="Ver orden ${esc(o.orden)}">Ver orden</a>
      <button class="btn btn-archivo" type="button" data-orden="${esc(o.orden)}" aria-label="Registrar orden ${esc(o.orden)}">Registrar</button>
    </div></td>
  </tr>`).join('') || `<tr><td colspan="9">${ordenes.length
    ? 'No hay calibraciones con estos filtros.'
    : 'No hay órdenes con PLAN 01 en el texto de la orden ni en su plan.'}</td></tr>`;
  $('pieOrdenes').textContent = `${numero(lista.length)} de ${plural(base.length, 'calibración', 'calibraciones')} del período`;
}


// Son de metrologia, pero no de los planes que exige el criterio
function pintarOtras() {
  const lista = otras.filter(o => filtroFecha.acepta(o.fechaPlan));
  $('seccionOtras').hidden = !lista.length;
  $('conteoOtras').textContent = plural(lista.length, 'orden no contada', 'órdenes no contadas');
  $('tablaOtras').innerHTML = lista.map(o => `<tr>
    <td class="fuerte">${enlaceOrden(o)}</td><td>${esc(o.descripcion)}</td><td>${fechaCorta(o.fechaPlan)}</td>
    <td>${pildora(estadoDe(o))}</td></tr>`).join('');
}


// ---------- Registro de una calibracion ----------

const mostrarErrorRegistro = texto => {
  $('registroError').textContent = texto;
  $('registroError').hidden = !texto;
  if (texto) $('registroError').scrollIntoView({ block: 'nearest' });
};

function mostrarExterna() {
  const externa = $('rCalibracion').value === 'EXTERNA';
  document.querySelectorAll('.solo-externa').forEach(e => { e.hidden = !externa; });
}

function pintarCertificados() {
  $('rCertificados').innerHTML = abierta.certificados.map(c => `<li>
    <a href="${API_BASE}/api/metrologia/certificados/${c.id}" target="_blank" rel="noopener">${esc(c.nombre)}</a>
    <button class="btn-texto" type="button" data-quitar="${c.id}" aria-label="Quitar ${esc(c.nombre)}">Quitar</button></li>`).join('')
    || '<li class="nota">Aún no hay archivos.</li>';
  $('rValidado').textContent = abierta.validadoPor
    ? `Validado por ${abierta.validadoPor} (${ROLES[abierta.validadoRol]}) el ${fechaHora(abierta.validadoEl)}`
    : abierta.certificados.length ? 'Indique quién revisó el certificado o la etiqueta.' : 'Primero suba el certificado o la etiqueta.';
  $('rValidadoPor').value = abierta.validadoPor;
  $('rValidadoRol').value = abierta.validadoRol;
  $('rValidadoPor').disabled = $('rValidadoRol').disabled = !abierta.certificados.length;
}

function abrirRegistro(numeroOrden) {
  abierta = ordenes.find(o => o.orden === numeroOrden);
  mostrarErrorRegistro('');
  $('registroTitulo').textContent = abierta.descripcion || `Orden ${abierta.orden}`;
  $('registroDetalle').textContent = `Orden ${abierta.orden} · ${estadoDe(abierta).texto} · Planificada ${fechaCorta(abierta.fechaPlan)}`;
  // Vacio = el que sale del texto de SAP
  $('rServicio').options[0].textContent = abierta.servicioAutomatico
    ? `Automático: ${SERVICIOS[abierta.servicioAutomatico]}` : 'Sin asignar';
  $('rServicio').value = abierta.servicioManual;
  $('rUbicacion').textContent = abierta.ubicacion ? `Ubicación en SAP: ${abierta.ubicacion}` : 'SAP no trae la descripción de la ubicación.';
  $('rCalibracion').value = abierta.calibracion;
  $('rProveedor').value = abierta.proveedor;
  $('rPatron').checked = abierta.patron;
  $('rEnviado').value = abierta.enviado;
  $('rRetornado').value = abierta.retornado;
  $('rObservacion').value = abierta.observacion;
  $('btnGuardar').disabled = $('btnSubir').disabled = sinTablas;
  mostrarExterna();
  pintarCertificados();
  $('registro').showModal();
}

// Boton bloqueado mientras se guarda; el error se ve dentro del registro
async function accionRegistro(boton, accion) {
  boton.disabled = true;
  mostrarErrorRegistro('');
  try {
    await accion();
  } catch (error) {
    console.error(error);
    mostrarErrorRegistro(error.message);
  } finally {
    boton.disabled = false;
  }
}

// Los archivos se guardan al momento; lo demas del formulario no se pierde
async function recargarCertificados() {
  await cargar();
  abierta = ordenes.find(o => o.orden === abierta.orden);
  pintarCertificados();
  pintar();
}

async function guardarRegistro() {
  await pedir(`/api/metrologia/ordenes/${abierta.orden}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      instrumento: abierta.instrumento,
      servicio: $('rServicio').value,
      calibracion: $('rCalibracion').value,
      patron: $('rPatron').checked,
      proveedor: $('rProveedor').value,
      enviado: $('rEnviado').value,
      retornado: $('rRetornado').value,
      observacion: $('rObservacion').value,
      validadoPor: $('rValidadoPor').value,
      validadoRol: $('rValidadoRol').value
    })
  });
  await cargar();
  $('registro').close();
  pintar();
  mostrarMensaje(`Se guardó la calibración de la orden ${abierta.orden}.`);
}


// ---------- Filtros al volver del detalle ----------

const CAMPOS_FILTRO = ['filtroServicio', 'filtroCalibracion', 'filtroEstado', 'filtroTexto', 'filtroMes', 'filtroDia'];

const recordarFiltros = () => sessionStorage.setItem('metrologia-filtros',
  JSON.stringify(Object.fromEntries(CAMPOS_FILTRO.map(id => [id, $(id).value]))));

// El dia va por su evento: asi aparece tambien "Quitar día"
function restaurarFiltros(guardados) {
  for (const id of CAMPOS_FILTRO) if (id !== 'filtroDia') $(id).value = guardados[id];
  if (guardados.filtroDia) {
    $('filtroDia').value = guardados.filtroDia;
    $('filtroDia').dispatchEvent(new Event('change'));
  }
}


// ---------- Inicio ----------

const opciones = (primera, valores) => `<option value="">${primera}</option>`
  + Object.entries(valores).map(([valor, texto]) => `<option value="${valor}">${texto}</option>`).join('');

function prepararPagina() {
  $('filtroServicio').innerHTML = opciones('Todos', { ...SERVICIOS, SIN: 'Sin asignar' });
  $('filtroCalibracion').innerHTML = opciones('Todas', { ...TIPOS_CALIBRACION, SIN: 'Sin asignar' });
  $('filtroEstado').innerHTML = opciones('Todos', Object.fromEntries(Object.values(ESTADOS).map(e => [e.id, e.texto])));
  $('rServicio').innerHTML = opciones('Sin asignar', SERVICIOS);
  $('rCalibracion').innerHTML = opciones('Sin asignar', TIPOS_CALIBRACION);
  $('rValidadoRol').innerHTML = opciones('Elija', ROLES);

  for (const id of ['filtroServicio', 'filtroCalibracion', 'filtroEstado']) $(id).addEventListener('change', pintarOrdenes);
  $('filtroTexto').addEventListener('input', pintarOrdenes);
  $('contenidoMetrologia').addEventListener('click', e => {
    const boton = e.target.closest('[data-orden]');
    if (boton) abrirRegistro(boton.dataset.orden);
  });

  $('btnCerrar').addEventListener('click', () => $('registro').close());
  $('rCalibracion').addEventListener('change', mostrarExterna);
  $('btnSubir').addEventListener('click', () => $('rArchivo').click());
  $('rArchivo').addEventListener('change', () => accionRegistro($('btnSubir'), async () => {
    const archivo = $('rArchivo').files[0];
    $('rArchivo').value = '';
    if (!archivo) return;
    const cuerpo = new FormData();
    cuerpo.append('archivo', archivo, archivo.name);
    await pedir(`/api/metrologia/ordenes/${abierta.orden}/certificados`, { method: 'POST', body: cuerpo });
    await recargarCertificados();
  }));
  $('rCertificados').addEventListener('click', e => {
    const boton = e.target.closest('[data-quitar]');
    if (!boton || !confirm('¿Quitar este archivo? También se quita la validación.')) return;
    accionRegistro(boton, async () => {
      await pedir(`/api/metrologia/certificados/${boton.dataset.quitar}`, { method: 'DELETE' });
      await recargarCertificados();
    });
  });
  $('formRegistro').addEventListener('submit', e => {
    e.preventDefault();
    accionRegistro($('btnGuardar'), guardarRegistro);
  });
}

(async () => {
  prepararPagina();
  try {
    await cargar();
    filtroFecha.actualizar((ordenes.length ? ordenes : otras).map(o => o.fechaPlan));
    // Se abre en el ultimo mes terminado: es el que ya se puede evaluar
    const meses = [...$('filtroMes').options].map(o => o.value).filter(Boolean);
    const actual = hoyLocal().slice(0, 7);
    $('filtroMes').value = meses.find(m => m < actual) || meses.at(-1) || '';
    const direccion = new URLSearchParams(location.search);
    const registrar = direccion.get('registrar');
    const guardados = JSON.parse(sessionStorage.getItem('metrologia-filtros'));
    if (guardados && (direccion.has('volver') || registrar)) restaurarFiltros(guardados);
    history.replaceState(null, '', location.pathname);   // al recargar no se repite

    mostrarMensaje('');
    $('contenidoMetrologia').hidden = false;
    pintar();
    if (ordenes.some(o => o.orden === registrar)) abrirRegistro(registrar);
  } catch (error) {
    console.error(error);
    mostrarMensaje(error.message, 'error');
  }
})();
