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

async function pintarLineas() {
  const { data } = await traerTabla('ip18');
  // Se conservan las guardadas aunque SAP ya no las traiga
  const lineas = [...new Set([...data.map(p => p.descripcion).filter(Boolean), ...editados.lineasCriticas])]
    .sort((a, b) => a.localeCompare(b, 'es'));
  $('listaLineas').innerHTML = lineas.map(l =>
    `<label><input type="checkbox" value="${esc(l)}" ${editados.lineasCriticas.includes(l) ? 'checked' : ''}> ${esc(l)}</label>`).join('');
}

// Estados que traen las ordenes, mas los guardados que SAP ya no trae
async function pintarEstados() {
  const porEstado = agrupar((await traerOrdenes()).filter(o => o.estadoInstalacion), o => o.estadoInstalacion);
  const estados = [...new Set([...porEstado.keys(), ...Object.keys(editados.estadosParo)])]
    .sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));

  $('listaEstados').innerHTML = estados.map((estado, i) => `<div>
    <label class="etiqueta" for="estado${i}">Estado ${esc(estado)} · ${plural(porEstado.get(estado)?.length || 0, 'orden', 'órdenes')}</label>
    <select class="campo" id="estado${i}" data-estado="${esc(estado)}">
      ${[['', 'Sin definir'], ['si', 'Requiere paro'], ['no', 'No requiere paro']].map(([valor, texto]) =>
        `<option value="${valor}" ${valor === (editados.estadosParo[estado] || '') ? 'selected' : ''}>${texto}</option>`).join('')}
    </select></div>`).join('') || '<p class="nota">Las órdenes aún no traen el estado de la instalación.</p>';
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
    estadosParo: Object.fromEntries([...document.querySelectorAll('#listaEstados select')]
      .filter(s => s.value).map(s => [s.dataset.estado, s.value]))
  };
  await Almacen.guardarParametros(valor);
  editados = structuredClone(valor);
  mostrarMensaje('Parámetros guardados. Las sugerencias de SAP ya usan estos valores.');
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

iniciarPagina(async () => {
  editados = structuredClone(Almacen.parametros());
  pintarParametros();
  await Promise.all([pintarFuentes(), pintarLineas(), pintarEstados()]);
  $('btnGuardar').addEventListener('click', () => conBoton($('btnGuardar'), guardarParametros));
  $('btnGuardar').disabled = false;
  mostrarMensaje('');
});
