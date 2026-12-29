// =====================================================
// PAGINA METROLOGIA: PLAN SEMANAL DEL EXCEL
// =====================================================

let instrumentos = [];
let fueraDelExcel = [];   // PLAN 01xx de SAP que el Excel no trae

const claveSemana = i => `${i.anio}-${String(i.semana).padStart(2, '0')}`;
const nombreSemana = clave => `Semana ${clave.slice(5)} · ${clave.slice(0, 4)}`;
const enlaceOrden = orden => `<a href="orden.html?orden=${encodeURIComponent(orden)}">${esc(orden)}</a>`;

const filtroFecha = crearFiltroFecha({ mes: $('filtroMes'), dia: $('filtroDia'), alCambiar: cambiarPeriodo });

const opciones = (primera, pares) => `<option value="">${primera}</option>`
  + pares.map(([valor, texto]) => `<option value="${esc(valor)}">${esc(texto)}</option>`).join('');

// Solo las semanas y areas que hay en el periodo; conserva lo elegido si sigue
function cambiarPeriodo() {
  const base = instrumentos.filter(i => filtroFecha.acepta(i.fecha));
  const llenar = (id, valores, texto = v => v) => {
    const elegido = $(id).value;
    $(id).innerHTML = opciones('Todas', valores.map(v => [v, texto(v)]));
    $(id).value = valores.includes(elegido) ? elegido : '';
  };
  llenar('filtroSemana', [...new Set(base.map(claveSemana))], nombreSemana);
  llenar('filtroArea', [...new Set(base.map(i => i.area).filter(Boolean))].sort());
  pintar();
}

function pintar() {
  recordarFiltros();
  const semana = $('filtroSemana').value;
  const area = $('filtroArea').value;
  const estado = $('filtroEstado').value;
  const texto = normalizar($('filtroTexto').value);

  // El estado filtra solo la tabla: si filtrara los totales, siempre darian 0 o 100 %
  const base = instrumentos.filter(i => filtroFecha.acepta(i.fecha)
    && (!semana || claveSemana(i) === semana) && (!area || i.area === area)
    && normalizar([i.orden, i.plan, i.codigo, i.tipo, i.maquina, i.observacion].join(' ')).includes(texto));

  pintarTotales(base);
  pintarTabla(base.filter(i => !estado || (estado === 'difiere' ? i.difiere : i.estado.id === estado)), base.length);
  pintarSemanas(base);
  pintarFuera();
}

function pintarTotales(base) {
  const r = resumirPlan(base);
  const difieren = base.filter(i => i.difiere).length;
  const tarde = base.filter(i => i.tarde).length;
  pintarResumenEstado($('resumenEstado'), [
    { texto: 'Total instrumentos', valor: r.total, nota: `En ${plural(r.ordenes, 'orden', 'órdenes')} de trabajo` },
    { texto: 'Completadas', valor: r.completadas, tono: 'verde', porcentaje: true, nota: tarde ? `${numero(tarde)} fuera de plazo` : '' },
    { texto: 'Pendientes', valor: r.pendientes, tono: 'azul', porcentaje: true, nota: 'Aún en plazo' },
    { texto: 'Vencidas', valor: r.vencidas, tono: 'rojo', porcentaje: true, nota: 'Orden abierta y fuera de plazo' },
    ...(r.sinDato ? [{ texto: 'Sin orden en SAP', valor: r.sinDato, porcentaje: true, nota: 'OT no encontrada o cancelada' }] : []),
    ...(difieren ? [{ texto: 'No coinciden', valor: difieren, tono: 'naranja', porcentaje: true, nota: 'El Excel dice otra cosa que SAP' }] : [])
  ]);
}

function notasEstado(i) {
  return [
    i.sap?.fechaNotificada && `${estaCompletada(i.sap) ? 'Notificada' : 'Notificación parcial'} ${fechaCorta(i.sap.fechaNotificada)}`,
    i.tarde && 'Fuera de plazo',
    i.difiere && 'No coincide con el Excel',
    i.observacion && esc(i.observacion)
  ].filter(Boolean).map(t => `<small>${t}</small>`).join('');
}

function pintarTabla(lista, total) {
  $('tablaPlan').innerHTML = lista.map(i => `<tr>
    <td class="corto">${esc(i.dia || '—')}<small>Semana ${i.semana}</small></td>
    <td class="fuerte">${i.sap ? enlaceOrden(i.orden) : esc(i.orden || '—')}</td>
    <td>${esc(i.plan || '—')}</td>
    <td>${esc(i.item || '—')}</td>
    <td class="ancho">${esc(i.area || '—')}</td>
    <td class="ancho">${esc(i.maquina || '—')}</td>
    <td>${esc(i.codigo || '—')}</td>
    <td class="ancho">${esc(i.tipo || '—')}</td>
    <td class="num">${i.frecuencia == null ? '—' : conComa(i.frecuencia)}</td>
    <td class="corto">${fechaCorta(i.fecha)}</td>
    <td class="corto">${fechaCorta(i.proxima)}</td>
    <td class="num">${i.realizado === true ? 1 : ''}</td>
    <td class="num">${i.realizado === false ? 1 : ''}</td>
    <td class="corto fija">${pildora(i.estado)}${notasEstado(i)}</td>
  </tr>`).join('') || '<tr><td colspan="14">No hay instrumentos con estos filtros.</td></tr>';
  const sinFecha = instrumentos.filter(i => !i.fecha).length;
  $('piePlan').textContent = `${numero(lista.length)} de ${plural(total, 'instrumento', 'instrumentos')} del período`
    + (sinFecha ? `. ${plural(sinFecha, 'instrumento no tiene', 'instrumentos no tienen')} Fecha de Calibración: se ${sinFecha === 1 ? 've' : 'ven'} en "Todos los meses"` : '');
}

function pintarSemanas(base) {
  $('tablaSemanas').innerHTML = [...agrupar(base, claveSemana)].map(([clave, lista]) => {
    const r = resumirPlan(lista);
    return `<tr><td class="fuerte">${nombreSemana(clave)}</td><td class="num">${r.total}</td><td class="num">${r.completadas}</td>
      <td class="num">${r.pendientes}</td><td class="num">${r.vencidas}</td><td class="num">${r.sinDato}</td><td class="num">${porcentajePlan(r)}</td></tr>`;
  }).join('') || '<tr><td colspan="7">No hay instrumentos con estos filtros.</td></tr>';
}

function pintarFuera() {
  const lista = fueraDelExcel.filter(o => filtroFecha.acepta(o.fechaPlan));
  $('seccionFuera').hidden = !lista.length;
  $('conteoFuera').textContent = plural(lista.length, 'orden', 'órdenes');
  $('tablaFuera').innerHTML = lista.map(o => `<tr><td class="fuerte">${enlaceOrden(o.orden)}</td><td>${esc(o.descripcion)}</td>
    <td>${fechaCorta(o.fechaPlan)}</td><td>${pildora(ESTADOS_PLAN[estaCompletada(o) ? 'completada' : estadoDe(o).id === 'vencida' ? 'vencida' : 'pendiente'])}</td></tr>`).join('');
}


// ---------- Filtros al volver del detalle ----------

const CAMPOS_FILTRO = ['filtroMes', 'filtroDia', 'filtroSemana', 'filtroArea', 'filtroEstado', 'filtroTexto'];

const recordarFiltros = () => sessionStorage.setItem('metrologia-plan-filtros',
  JSON.stringify(Object.fromEntries(CAMPOS_FILTRO.map(id => [id, $(id).value]))));

function restaurarFiltros(guardados) {
  $('filtroMes').value = guardados.filtroMes;
  if (guardados.filtroDia) {   // por su evento: asi aparece tambien "Quitar día"
    $('filtroDia').value = guardados.filtroDia;
    $('filtroDia').dispatchEvent(new Event('change'));
  }
  cambiarPeriodo();
  for (const id of ['filtroSemana', 'filtroArea', 'filtroEstado', 'filtroTexto']) $(id).value = guardados[id];
  pintar();
}


// ---------- Inicio ----------

(async () => {
  try {
    const [plan, sap] = await Promise.all([pedir('/api/metrologia/plan-semanal'), pedir('/api/metrologia/consultar')]);
    if (!plan.data.length) {
      mostrarMensaje('Todavía no se ha cargado el Excel del plan semanal. Ejecute PLAN_CALIBRACION.vbs en su PC. Las órdenes de SAP están en "Órdenes y certificados".', 'aviso');
      return;
    }
    const hoy = hoyLocal();
    instrumentos = unirConSAP(plan.data, sap, hoy);
    fueraDelExcel = conEstado(sap.data.filter(o => o.exigida && !o.enExcel), sap.toleranciaDias, hoy);
    $('lastUpdate').textContent = fechaHora(plan.actualizado);

    $('filtroEstado').innerHTML = opciones('Todos',
      [...Object.values(ESTADOS_PLAN).map(e => [e.id, e.texto]), ['difiere', 'No coincide con el Excel']]);
    for (const id of ['filtroSemana', 'filtroArea', 'filtroEstado']) $(id).addEventListener('change', pintar);
    $('filtroTexto').addEventListener('input', pintar);

    // Se abre en el mes actual o, si no tiene plan, en el ultimo que ya empezo
    filtroFecha.actualizar(instrumentos.map(i => i.fecha));
    const meses = [...$('filtroMes').options].map(o => o.value).filter(Boolean);
    $('filtroMes').value = meses.find(m => m <= hoy.slice(0, 7)) || meses.at(-1) || '';

    const guardados = JSON.parse(sessionStorage.getItem('metrologia-plan-filtros'));
    const vuelve = new URLSearchParams(location.search).has('volver');
    history.replaceState(null, '', location.pathname);   // al recargar no se repite

    mostrarMensaje('');
    $('contenidoPlan').hidden = false;
    if (guardados && vuelve) restaurarFiltros(guardados); else cambiarPeriodo();
  } catch (error) {
    console.error(error);
    mostrarMensaje(error.message, 'error');
  }
})();
