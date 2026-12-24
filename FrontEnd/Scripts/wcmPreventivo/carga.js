// =====================================================
// FUENTES DE DATOS Y PARAMETROS
// =====================================================

const FUENTES = [
  { codigo: 'IW39', contenido: 'Órdenes preventivas', ruta: '/api/ordenes/consultar?preventivo=1' },
  { codigo: 'IW47', contenido: 'Notificaciones', ruta: '/api/iw47/consultar?limite=1' },
  { codigo: 'IW49N', contenido: 'Actividades y horas planificadas', ruta: '/api/iw49n/resumen' },
  { codigo: 'MB51', contenido: 'Consumo de materiales 261/262', ruta: '/api/mb51/consultar?limite=1' },
  { codigo: 'MM60', contenido: 'Precios de materiales', ruta: '/api/mm60/consultar?limite=1' },
  { codigo: 'IP18', contenido: 'Posiciones y frecuencia del plan', ruta: '/api/ip18/consultar?limite=1' },
  { codigo: 'IA09', contenido: 'Hojas de ruta (solo cabecera)', ruta: '/api/ia09/consultar?limite=1' }
];

const LISTAS = { gruposInsumos: 'listaGrupos', palabrasInsumos: 'listaPalabras' };
let editados = null;


// ---------- Estado de las fuentes ----------

async function pintarFuentes() {
  const estados = await Promise.all(FUENTES.map(async f => {
    try {
      const json = await pedirConCache(f.ruta);
      // La API de ordenes devuelve la hora de la consulta, no la de la carga
      return { filas: json.total ?? json.cantidadOrdenes, fecha: json.total == null ? null : json.lastUpdate };
    } catch (error) {
      return { error: error.message };
    }
  }));

  $('tablaFuentes').innerHTML = FUENTES.map((f, i) => {
    const e = estados[i];
    return `<tr><td class="fuerte">${f.codigo}</td><td>${f.contenido}</td>
      <td>${e.fecha ? fechaHora(e.fecha) : 'No la informa la API'}</td>
      <td class="num">${numero(e.filas)}</td>
      <td>${e.error ? `<span class="pildora bajo">Error</span><small>${esc(e.error)}</small>`
        : e.filas ? '<span class="pildora ok">Con datos</span>' : '<span class="pildora medio">Vacía</span>'}</td></tr>`;
  }).join('');

  $('lastUpdate').textContent = fechaHora(estados[1].fecha);
}


// ---------- Parametros ----------

function pintarParametros() {
  $('tolerancia').value = editados.toleranciaDias;
  $('limiteNotificar').value = editados.limiteNotificarDias;
  $('toleranciaHoras').value = editados.toleranciaHoras;

  for (const [clave, id] of Object.entries(LISTAS)) {
    $(id).innerHTML = editados[clave].map((v, i) => `<span>${esc(v)}
      <button type="button" data-clave="${clave}" data-indice="${i}" aria-label="Quitar ${esc(v)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg></button></span>`).join('')
      || '<p class="nota">Lista vacía.</p>';
  }
}

function pintarCapex() {
  $('tablaCapex').innerHTML = editados.ordenesCapex.map((x, i) => `<tr>
    <td class="fuerte">${esc(x.orden)}</td>
    <td>${x.medida ? esc(x.medida) : '<span class="pildora bajo">Sin medida</span>'}</td>
    <td class="num">${numero(x.monto, 2)}</td>
    <td class="num"><button class="btn-texto" type="button" data-capex="${i}" aria-label="Quitar la orden ${esc(x.orden)}">Quitar</button></td></tr>`).join('')
    || '<tr><td colspan="4">Ninguna orden registrada: todas salen como No aplica.</td></tr>';
}

const avisarSinGuardar = () => mostrarMensaje('La lista CAPEX cambió. Pulse "Guardar parámetros" para conservarla.', 'aviso');

// Si la orden ya estaba, se reemplaza
function agregarCapex() {
  const orden = $('capexOrden').value.trim().replace(/^0+/, '');
  if (!/^\d{1,20}$/.test(orden)) throw new Error('Escriba el número de la orden CAPEX, solo con dígitos.');
  if (!$('capexMonto').validity.valid) throw new Error('El monto debe ser un número positivo con hasta dos decimales.');

  const registro = { orden, medida: $('capexMedida').value.trim(), monto: $('capexMonto').value === '' ? null : Number($('capexMonto').value) };
  const posicion = editados.ordenesCapex.findIndex(x => x.orden === orden);
  if (posicion < 0) editados.ordenesCapex.push(registro); else editados.ordenesCapex[posicion] = registro;

  for (const id of ['capexOrden', 'capexMedida', 'capexMonto']) $(id).value = '';
  $('capexOrden').focus();
  pintarCapex();
  avisarSinGuardar();
}

async function pintarLineas() {
  const { data } = await traerTabla('ip18');
  // Se conservan las guardadas aunque SAP ya no las traiga
  const lineas = [...new Set([...data.map(p => p.descripcion).filter(Boolean), ...editados.lineasCriticas])]
    .sort((a, b) => a.localeCompare(b, 'es'));
  $('listaLineas').innerHTML = lineas.map(l =>
    `<label><input type="checkbox" value="${esc(l)}" ${editados.lineasCriticas.includes(l) ? 'checked' : ''}> ${esc(l)}</label>`).join('');
}

function agregarValor(clave, campo) {
  const valor = $(campo).value.trim().toUpperCase();
  if (valor && !editados[clave].includes(valor)) editados[clave].push(valor);
  $(campo).value = '';
  leerNumeros();
  pintarParametros();
}

// Conserva lo escrito en los campos antes de volver a pintar
function leerNumeros() {
  editados.toleranciaDias = $('tolerancia').value;
  editados.limiteNotificarDias = $('limiteNotificar').value;
  editados.toleranciaHoras = $('toleranciaHoras').value;
}

async function guardarParametros() {
  const entero = (id, nombre, maximo = 90) => {
    const texto = $(id).value.trim();
    if (!/^\d{1,3}$/.test(texto) || Number(texto) > maximo) throw new Error(`${nombre} debe ser un número entero entre 0 y ${maximo}.`);
    return Number(texto);
  };
  const valor = {
    toleranciaDias: entero('tolerancia', 'La tolerancia'),
    limiteNotificarDias: entero('limiteNotificar', 'El límite para notificar'),
    toleranciaHoras: entero('toleranciaHoras', 'La diferencia de horas', 100),
    gruposInsumos: editados.gruposInsumos,
    palabrasInsumos: editados.palabrasInsumos,
    lineasCriticas: [...document.querySelectorAll('#listaLineas input:checked')].map(c => c.value),
    ordenesCapex: editados.ordenesCapex
  };
  await Almacen.guardarParametros(valor);
  editados = structuredClone(valor);
  mostrarMensaje('Parámetros guardados. Las sugerencias ya usan estos valores.');
}


// ---------- Eventos ----------

for (const [clave, campo, boton] of [['gruposInsumos', 'nuevoGrupo', 'btnAgregarGrupo'], ['palabrasInsumos', 'nuevaPalabra', 'btnAgregarPalabra']]) {
  $(boton).addEventListener('click', () => agregarValor(clave, campo));
  $(campo).addEventListener('keydown', e => { if (e.key === 'Enter') agregarValor(clave, campo); });
}

document.querySelector('main').addEventListener('click', e => {
  const boton = e.target.closest('[data-clave]');
  if (!boton) return;
  editados[boton.dataset.clave].splice(Number(boton.dataset.indice), 1);
  leerNumeros();
  pintarParametros();
});

$('formCapex').addEventListener('submit', e => {
  e.preventDefault();
  try { agregarCapex(); } catch (error) { mostrarMensaje(error.message, 'error'); }
});

$('tablaCapex').addEventListener('click', e => {
  const boton = e.target.closest('[data-capex]');
  if (!boton) return;
  editados.ordenesCapex.splice(Number(boton.dataset.capex), 1);
  pintarCapex();
  avisarSinGuardar();
});

iniciarPagina(async () => {
  editados = structuredClone(Almacen.parametros());
  pintarParametros();
  pintarCapex();
  await Promise.all([pintarFuentes(), pintarLineas()]);
  $('btnGuardar').addEventListener('click', () => conBoton($('btnGuardar'), guardarParametros));
  $('btnGuardar').disabled = false;
  mostrarMensaje('');
});
