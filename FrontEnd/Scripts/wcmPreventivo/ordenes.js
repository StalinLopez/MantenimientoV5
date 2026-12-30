// =====================================================
// LISTADO DE ORDENES Y MUESTRA
// =====================================================

const POR_PAGINA = 25;

let filas = [];
let vista = [];
let revisiones = new Map();
let pagina = 1;
let cargaActual = 0;
let periodo;

// Al llegar desde un numero del resumen: { criterio, tipo, valor, motivo }
//   tipo 'sap' = lo que sugiere SAP; 'marca' = lo que marco la persona
let detalle = null;

const NOMBRES_DETALLE = {
  sap: { cumple: 'Cumple según SAP', no: 'No cumple según SAP', na: 'No aplica según SAP', revisar: 'Comprobar' },
  marca: { cumple: 'Marcadas Cumple', no: 'Marcadas No cumple', na: 'Marcadas No aplica', falta: 'Sin marcar' }
};

const FILTROS_TIEMPO = {
  sin: h => !h,
  corta: h => h > 0 && h < 2,
  media: h => h >= 2 && h <= 8,
  larga: h => h > 8
};

const FILTROS_COSTO = {
  igual: d => Math.abs(d) < 0.01,
  registrado: d => d <= -0.01,   // IW39 mayor que el calculado
  calculado: d => d >= 0.01      // calculado mayor que IW39
};

const diferencia = f => redondear(f.materiales.costo - (f.orden.costoReal || 0));


// ---------- Carga ----------

async function cargarOrdenes() {
  const elegido = leerPeriodo();
  const turno = ++cargaActual;
  mostrarMensaje(`Consultando SAP: ${elegido.nombre}…`, 'cargando');

  const datos = await cargarConRevisiones(elegido);
  if (turno !== cargaActual) return;   // ya se eligio otro mes o dia

  periodo = elegido;

  filas = datos.filas;
  revisiones = new Map(datos.revisiones.map(r => [r.orden, r]));
  $('lastUpdate').textContent = fechaHora(datos.actualizado);
  mostrarMensaje('');

  llenar('filtroLinea', 'Todas las líneas', filas.map(f => f.linea));
  llenar('filtroEstado', 'Todos los estados', filas.map(f => f.orden.estadoOrden));
  llenar('filtroPuesto', 'Todos los puestos', filas.map(f => f.orden.responsable));
  filtrar();
}

// Llena un filtro conservando lo que estaba elegido
function llenar(id, todos, valores) {
  const elegido = $(id).value;
  const opciones = [...new Set(valores)].sort((a, b) => a.localeCompare(b, 'es'));
  $(id).innerHTML = `<option value="">${todos}</option>` + opciones.map(v => `<option>${esc(v)}</option>`).join('');
  if (opciones.includes(elegido)) $(id).value = elegido;
}


// ---------- Filtros ----------

function filtrar() {
  const v = id => $(id).value;
  const buscar = normalizar(v('buscarOrden'));
  const revision = document.querySelector('input[name="revision"]:checked').value;

  const coinciden = filas.filter(f => {
    const o = f.orden;
    const estado = resultadoRevision(revisiones.get(o.orden)).estado;
    return esDelTipo(f, v('filtroTipo'))
      && (!v('filtroLinea') || f.linea === v('filtroLinea'))
      && (!v('filtroEstado') || o.estadoOrden === v('filtroEstado'))
      && (!v('filtroPuesto') || o.responsable === v('filtroPuesto'))
      && (!v('filtroTiempo') || FILTROS_TIEMPO[v('filtroTiempo')](f.notif.horas))
      && (!v('filtroCosto') || FILTROS_COSTO[v('filtroCosto')](diferencia(f)))
      && (!revision
        || (revision === 'muestra' && estado !== 'fuera')
        || (revision === 'pendiente' && estado === 'pendiente')
        || (revision === 'revisada' && (estado === 'cumple' || estado === 'no')))
      && (!buscar || normalizar([o.orden, o.statusSAP, o.descripcion, o.descripcionEquipo, o.equipo, f.linea, f.posicion?.ubicacion_tecnica].join(' ')).includes(buscar))
      && (!detalle || valorDetalle(f) === detalle.valor);
  });
  pintarDetalle(coinciden);
  vista = detalle?.motivo ? coinciden.filter(f => motivoDe(f) === detalle.motivo) : coinciden;
  pagina = 1;
  pintar();
}


// ---------- Ordenes de un numero del resumen ----------

function leerDetalle() {
  const url = new URLSearchParams(location.search);
  const criterio = CRITERIOS.find(c => c.id === url.get('criterio'));
  const tipo = url.has('marca') ? 'marca' : 'sap';
  const valor = url.get(tipo);
  if (!criterio || !Object.hasOwn(NOMBRES_DETALLE[tipo], valor)) return;

  detalle = { criterio, tipo, valor, motivo: '', deMuestra: tipo === 'marca' };
  filtrosIniciales();
}

// El resumen cuenta las marcas en toda la muestra y lo que dice SAP en todas las preventivas
function filtrosIniciales() {
  $('filtroTipo').value = detalle?.deMuestra ? '' : 'preventivo';
  document.querySelector(`input[name="revision"][value="${detalle?.deMuestra ? 'muestra' : ''}"]`).checked = true;
}

const motivoDe = f => f.criterios[detalle.criterio.id].motivo;

const valorDetalle = f => detalle.tipo === 'sap' ? f.criterios[detalle.criterio.id].sugerencia
  : revisiones.get(f.orden.orden)?.marcas[detalle.criterio.id] || 'falta';

// Los motivos y cuantas ordenes tiene cada uno; al pulsar uno se ven solo esas
function pintarDetalle(lista) {
  $('detalleCriterio').hidden = !detalle;
  $('columnaSugerencia').textContent = detalle ? 'Motivo' : 'SAP sugiere';
  if (!detalle) return;

  $('tituloDetalle').textContent = `${detalle.criterio.nombre}: ${NOMBRES_DETALLE[detalle.tipo][detalle.valor]}`;
  $('totalDetalle').textContent = `${numero(lista.length)} ${lista.length === 1 ? 'orden' : 'órdenes'} · ${detalle.criterio.fuente}`;

  const conMotivos = detalle.tipo === 'sap' && (detalle.valor === 'no' || detalle.valor === 'revisar');
  const motivos = conMotivos ? [...agrupar(lista, motivoDe)].sort((a, b) => b[1].length - a[1].length) : [];
  // Otro mes u otro filtro puede dejar sin ordenes el motivo elegido
  if (!motivos.some(([motivo]) => motivo === detalle.motivo)) detalle.motivo = '';

  $('listaMotivos').innerHTML = motivos.map(([motivo, suyas]) => `<li>
    <button type="button" data-motivo="${esc(motivo)}" aria-pressed="${motivo === detalle.motivo}">
      <span>${esc(motivo)}</span><strong>${numero(suyas.length)}</strong></button></li>`).join('');
}

// Lo que dice SAP de la caracteristica y, si la hay, la observacion de quien reviso
function motivoHtml(f, revision) {
  const observacion = revision?.observaciones[detalle.criterio.id];
  return `<td class="motivo">${esc(f.criterios[detalle.criterio.id].texto)}${observacion ? `<small>Observación: ${esc(observacion)}</small>` : ''}</td>`;
}


// ---------- Tabla ----------

function pintar() {
  const suma = campo => redondear(vista.reduce((s, f) => s + (campo(f) || 0), 0));
  const registrado = suma(f => f.orden.costoReal);
  const calculado = suma(f => f.materiales.costo);

  $('subtitulo').textContent = `${periodo.nombre} · ${plural(revisiones.size, 'orden en la muestra', 'órdenes en la muestra')}`;
  pintarEstados(vista);
  $('tHoras').textContent = `${numero(suma(f => f.notif.horas), 1)} h`;
  $('tRegistrado').textContent = dinero(registrado);
  $('tCalculado').textContent = dinero(calculado);
  $('tDiferencia').textContent = dinero(redondear(calculado - registrado));

  const paginas = Math.max(1, Math.ceil(vista.length / POR_PAGINA));
  pagina = Math.min(pagina, paginas);
  const visibles = vista.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA);

  $('tablaOrdenes').innerHTML = visibles.map(filaHtml).join('')
    || '<tr><td colspan="10">Ninguna orden coincide con los filtros.</td></tr>';
  $('conteo').textContent = `${numero(vista.length)} de ${numero(filas.length)} órdenes · página ${pagina} de ${paginas}`;
  $('btnAnterior').disabled = pagina === 1;
  $('btnSiguiente').disabled = pagina === paginas;
  $('btnAzar').disabled = !vista.some(f => !revisiones.has(f.orden.orden));
  recordarLista();
}

function filaHtml(f) {
  const o = f.orden;
  const revision = revisiones.get(o.orden);
  const r = resultadoRevision(revision);
  const sugeridas = Object.values(f.criterios);
  const cuantas = tipo => sugeridas.filter(s => s.sugerencia === tipo).length;
  const dif = diferencia(f);

  return `<tr>
    <td><input type="checkbox" data-orden="${o.orden}" ${revision ? 'checked' : ''} aria-label="Incluir la orden ${o.orden} en la muestra"></td>
    <td><a href="orden.html?orden=${o.orden}">${o.orden}</a><small>${esc(o.responsable)}</small></td>
    <td class="equipo">${esc(o.descripcionEquipo || o.equipo)}<small>${esc(f.linea)}</small><small>${esc(o.descripcion)}</small></td>
    <td><span class="pildora estado">${esc(o.estadoOrden.replace('ORDEN ', ''))}</span>${estatusSAP(o)}</td>
    <td>${fechaCorta(o.fechaPlanilla)}<small>Ejec. ${fechaCorta(f.fin)}</small></td>
    <td class="num">${f.notif.horas ? numero(f.notif.horas, 1) : '—'}</td>
    <td class="num">${numero(o.costoReal, 2)}</td>
    <td class="num">${numero(f.materiales.costo, 2)}<small class="${dif > 0 ? 'bajo' : ''}">${dif > 0 ? '+' : ''}${numero(dif, 2)}</small>${f.salidas === 'sinSalidas' ? '<small>Sin salidas de almacén</small>' : ''}</td>
    ${detalle ? motivoHtml(f, revision) : `<td><span class="ok">${cuantas('cumple')} cumplen</span><small class="bajo">${cuantas('no')} no cumplen</small>${cuantas('na') ? `<small>${cuantas('na')} no aplican</small>` : ''}<small>${cuantas('revisar')} por comprobar</small></td>`}
    <td>${pildora(RESULTADOS[r.estado])}${r.estado === 'pendiente' ? `<small>${r.marcadas} de ${CRITERIOS.length} marcadas</small>` : ''}</td>
  </tr>`;
}


// ---------- Volver a la lista como estaba ----------

const CAMPOS_FILTRO = ['filtroTipo', 'filtroLinea', 'filtroEstado', 'filtroPuesto', 'filtroTiempo', 'filtroCosto', 'buscarOrden'];

// En el historial sirve al boton Atras; en la sesion, al enlace "Volver a órdenes"
function recordarLista() {
  const lista = {
    direccion: location.pathname + location.search,
    campos: Object.fromEntries(CAMPOS_FILTRO.map(id => [id, $(id).value])),
    revision: document.querySelector('input[name="revision"]:checked').value,
    motivo: detalle?.motivo || '',
    pagina
  };
  history.replaceState(lista, '');
  sessionStorage.setItem('wcm-lista', JSON.stringify(lista));
}

function listaRecordada() {
  if (!new URLSearchParams(location.search).has('volver')) return history.state;
  const lista = JSON.parse(sessionStorage.getItem('wcm-lista'));
  history.replaceState(lista, '', lista?.direccion || location.pathname);
  return lista;
}

function restaurarLista(lista) {
  for (const id of CAMPOS_FILTRO) $(id).value = lista.campos[id];
  document.querySelector(`input[name="revision"][value="${lista.revision}"]`).checked = true;
  if (detalle) detalle.motivo = lista.motivo;
  filtrar();
  pagina = lista.pagina;
  pintar();
}


// ---------- Muestra ----------

async function refrescarRevisiones() {
  const lista = revisionesDeFilas(await Almacen.revisionesDe(periodo.meses), filas, periodo);
  revisiones = new Map(lista.map(r => [r.orden, r]));
}

// Cada orden entra en la muestra del mes en que estaba planificada
async function agregarAMuestra(ordenes) {
  const mesDe = new Map(filas.map(f => [f.orden.orden, f.orden.fechaPlanilla.slice(0, 7)]));
  for (const [mes, delMes] of agrupar(ordenes, o => mesDe.get(o))) await Almacen.agregar(delMes, mes);
}

async function cambiarMuestra(casilla) {
  const orden = casilla.dataset.orden;
  const revision = revisiones.get(orden);
  const conTrabajo = revision && (Object.keys(revision.marcas).length || revision.evidencias.length || revision.accionMejora);

  if (conTrabajo && !confirm(`La orden ${orden} ya tiene marcas o evidencias. Si la quita de la muestra se borran. ¿Quitarla?`)) {
    casilla.checked = true;
    return;
  }
  casilla.disabled = true;
  try {
    if (revision) await Almacen.quitar(orden);
    else await agregarAMuestra([orden]);
    await refrescarRevisiones();
    mostrarMensaje('');
  } catch (error) {
    mostrarMensaje(error.message, 'error');
  }
  pintar();
}

// Elige ordenes al azar entre las filtradas que aun no estan en la muestra
async function elegirAlAzar() {
  const cantidad = Number($('cantidadAzar').value);
  if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > 500) throw new Error('Escriba una cantidad entre 1 y 500.');

  const libres = vista.map(f => f.orden.orden).filter(o => !revisiones.has(o));
  for (let i = libres.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [libres[i], libres[j]] = [libres[j], libres[i]];
  }
  const elegidas = libres.slice(0, cantidad);
  await agregarAMuestra(elegidas);
  await refrescarRevisiones();
  mostrarMensaje(`Se agregaron ${plural(elegidas.length, 'orden', 'órdenes')} a la muestra.`);
}


// ---------- Exportar a Excel (CSV) ----------

function exportar() {
  const decimal = v => v == null ? '' : String(v).replace('.', ',');
  // Un texto que empieza con = + - @ Excel lo ejecutaria como formula
  const texto = v => `"${String(v ?? '').replace(/^(?=[=+\-@\t])/, "'").replace(/"/g, '""')}"`;

  const titulos = ['Orden', 'Descripción', 'Equipo', 'Línea', 'Puesto', 'Estado', 'Estatus SAP', 'Fecha plan', 'Ejecución', 'Días de diferencia', 'Horas',
    'Costo plan IW39', 'Costo real IW39', 'Costo calculado', 'Revisión', 'Revisado por', 'Acción de mejora', ...CRITERIOS.flatMap(c => [`${c.nombre}: marca`, `${c.nombre}: SAP`])];

  const lineas = vista.map(f => {
    const o = f.orden;
    const r = revisiones.get(o.orden);
    return [texto(o.orden), texto(o.descripcion), texto(o.descripcionEquipo), texto(f.linea), texto(o.responsable), texto(o.estadoOrden), texto(o.statusSAP),
      fechaCorta(o.fechaPlanilla), fechaCorta(f.fin), f.dias ?? '', decimal(f.notif.horas), decimal(o.costoPlan), decimal(o.costoReal),
      decimal(f.materiales.costo), RESULTADOS[resultadoRevision(r).estado].texto, texto(r?.revisor), texto(r?.accionMejora),
      ...CRITERIOS.flatMap(c => [{ cumple: 'Cumple', no: 'No cumple', na: 'No aplica' }[r?.marcas[c.id]] || '', texto(f.criterios[c.id].texto)])
    ].join(';');
  });

  // El BOM hace que Excel reconozca las tildes
  const archivo = new Blob(['\ufeff' + [titulos.map(texto).join(';'), ...lineas].join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const enlace = document.createElement('a');
  enlace.href = URL.createObjectURL(archivo);
  enlace.download = `wcm_preventivo_${periodo.archivo}.csv`;
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(enlace.href), 1000);
}


// ---------- Eventos ----------

for (const id of CAMPOS_FILTRO) if (id !== 'buscarOrden') $(id).addEventListener('change', filtrar);
for (const r of document.querySelectorAll('input[name="revision"]')) r.addEventListener('change', filtrar);
$('buscarOrden').addEventListener('input', filtrar);

$('listaMotivos').addEventListener('click', e => {
  const motivo = e.target.closest('[data-motivo]')?.dataset.motivo;
  if (!motivo) return;
  detalle.motivo = motivo === detalle.motivo ? '' : motivo;   // pulsar otra vez lo quita
  filtrar();
});

// Deja la pagina con todas las ordenes, sin tocar los demas filtros
$('btnVerTodas').addEventListener('click', () => {
  detalle = null;
  history.replaceState(null, '', location.pathname);
  filtrosIniciales();
  filtrar();
});

$('btnLimpiar').addEventListener('click', () => {
  if (detalle) detalle.motivo = '';
  for (const id of ['filtroLinea', 'filtroEstado', 'filtroPuesto', 'filtroTiempo', 'filtroCosto', 'buscarOrden']) $(id).value = '';
  filtrosIniciales();
  filtrar();
});

$('btnAnterior').addEventListener('click', () => { pagina--; pintar(); });
$('btnSiguiente').addEventListener('click', () => { pagina++; pintar(); });
$('btnExportar').addEventListener('click', exportar);
$('btnAzar').addEventListener('click', async () => { await conBoton($('btnAzar'), elegirAlAzar); pintar(); });
$('tablaOrdenes').addEventListener('change', e => { if (e.target.dataset.orden) cambiarMuestra(e.target); });

iniciarPagina(async () => {
  const recordada = listaRecordada();
  prepararPeriodo(await traerOrdenes(), () => cargarOrdenes().catch(e => mostrarMensaje(e.message, 'error')));
  leerDetalle();
  await cargarOrdenes();

  const linea = new URLSearchParams(location.search).get('linea');
  if (recordada) restaurarLista(recordada);
  else if (linea) { $('filtroLinea').value = linea; filtrar(); }
});
