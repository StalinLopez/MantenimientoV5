// =====================================================
// PAGINA DEL CRITERIO SEMANAL DE AVISOS
// =====================================================

const POR_PAGINA = 20;
const SEMANAS_EN_LISTA = 26;

// Mismas claves que MARCAS en Backend/avisos/getCriterioSemanal.py
const MARCAS = [
  { id: 'metodo', nombre: '1. Las anomalías se reportan con un método aprobado por el staff',
    campo: { id: 'documento', texto: 'Documento del método: código, nombre o enlace', atributos: 'maxlength="300"' } },
  { id: 'registro', nombre: '2. Las anomalías se transforman en avisos de SAP',
    campo: { id: 'anomalias', texto: 'Anomalías reportadas en la semana', atributos: 'type="number" min="0" max="100000" step="1"' } },
  { id: 'informacion', nombre: '3. Los avisos tienen la información necesaria' },
  { id: 'atencion', nombre: '4. Los avisos se atienden según su prioridad',
    campo: { id: 'fechaReunion', texto: 'Fecha de la reunión semanal de programación', atributos: 'type="date"' } }
];

const ATENCION = {
  'DENTRO DE TIEMPO': { clase: 'ok', texto: 'Atendido a tiempo' },
  'FUERA DE TIEMPO': { clase: 'bajo', texto: 'Atendido tarde' },
  'VENCIDO': { clase: 'bajo', texto: 'Vencido' },
  'PENDIENTE DE EJECUCIÓN': { clase: 'info', texto: 'En plazo' }
};

let avisos = [];
let deLaSemana = [];
let resumen;
let semana = '';
let entrevistas = [];
let vista = [];
let pagina = 0;
let sinGuardar = false;
let cargaActual = 0;

const porciento = (parte, total) => total ? `${numero(Math.floor(parte * 1000 / total) / 10, 1)} %` : '—';
const nombreSemana = lunes => `${fechaCorta(lunes)} al ${fechaCorta(sumarDias(lunes, 6))}`;
const dias = horas => horas == null ? 'sin fecha' : plural(Math.floor(horas / 24), 'día', 'días');


// ---------- Semana ----------

async function cargarSemana() {
  const turno = ++cargaActual;
  deLaSemana = avisos.filter(a => a.semana === semana);
  resumen = resumirSemana(deLaSemana);
  sinGuardar = false;
  mostrarMensaje('');
  $('btnGuardar').disabled = true;
  pintarRevision(null);
  pintarSap();
  filtrar();

  let revision = null, problema = '', documentoAnterior = '';
  try {
    ({ data: revision, documentoAnterior } = await pedir(`/api/avisos/criterio/${semana}`));
  } catch (error) {
    problema = error.codigo === 'SIN_TABLAS'
      ? 'Todavía no se puede guardar la revisión: falta ejecutar Backend/avisos/criterio_semanal.sql en Neon. Los datos de SAP sí están completos.'
      : `No se pudo leer la revisión guardada, por eso no se puede guardar. ${error.message}`;
  }
  if (turno !== cargaActual) return;   // ya se eligio otra semana

  $('sinTabla').textContent = problema;
  $('sinTabla').hidden = !problema;
  $('btnGuardar').disabled = Boolean(problema);
  if (revision) pintarRevision(revision);
  else if (documentoAnterior && !sinGuardar) $('documento').value = documentoAnterior;
}

function elegirSemana(lunes) {
  if (sinGuardar && !confirm('Hay cambios sin guardar en esta semana. ¿Desea descartarlos?')) {
    $('filtroSemana').value = semana;
    return;
  }
  semana = lunes;
  if (![...$('filtroSemana').options].some(o => o.value === lunes)) $('filtroSemana').add(new Option(nombreSemana(lunes), lunes));
  $('filtroSemana').value = lunes;
  cargarSemana();
}


// ---------- Lo que dice SAP ----------

function pintarSap() {
  const r = resumen;
  $('kAvisos').textContent = numero(r.total);
  $('nAvisos').textContent = `${plural(r.atendidos, 'atendido', 'atendidos')} · ${plural(r.total - r.atendidos, 'pendiente', 'pendientes')}`;
  $('kInformacion').textContent = porciento(r.completos, r.total);
  $('nInformacion').textContent = `${numero(r.completos)} de ${plural(r.total, 'aviso', 'avisos')}`;
  $('kAtencion').textContent = porciento(r.dentro, r.evaluables);
  const sinEvaluar = r.total - r.evaluables;
  $('nAtencion').textContent = `${numero(r.dentro)} de ${plural(r.evaluables, 'aviso', 'avisos')} · Averías 24 h, solicitudes 72 h`
    + (sinEvaluar ? ` · ${numero(sinEvaluar)} sin evaluar` : '');

  $('tablaFaltantes').innerHTML = DATOS_AVISO.map(d => {
    const n = deLaSemana.filter(a => a.faltantes.includes(d.nombre)).length;
    return `<tr><td class="fuerte">${d.nombre}</td><td class="num${n ? ' bajo' : ''}">${numero(n)}</td></tr>`;
  }).join('');

  const prioridades = [...agrupar(deLaSemana, a => a.prioridad)].sort(([a], [b]) => !a - !b || a.localeCompare(b, 'es', { numeric: true }));
  $('tablaPrioridades').innerHTML = prioridades.map(([prioridad, lista]) => {
    const p = resumirSemana(lista);
    return `<tr><td class="fuerte">${esc(prioridad) || 'Sin prioridad'}</td><td class="num">${numero(p.total)}</td>
      <td class="num">${numero(p.dentro)}</td><td class="num${p.evaluables > p.dentro ? ' bajo' : ''}">${numero(p.evaluables - p.dentro)}</td>
      <td class="num">${numero(p.total - p.evaluables)}</td></tr>`;
  }).join('') || '<tr><td colspan="5">No hay avisos en esta semana.</td></tr>';
}

// Pendientes por ubicación técnica (área productiva) o por puesto de trabajo
function pintarAreas() {
  const campo = $('fAgrupar').value;
  const pendientes = avisos.filter(a => !a.atendido);
  const areas = [...agrupar(pendientes, a => a[campo] || 'Sin dato')].map(([area, lista]) => ({
    area, total: lista.length,
    vencidos: lista.filter(a => a.estadoTiempo === 'VENCIDO').length,
    antiguo: Math.max(...lista.map(a => a.horasAbierto ?? -1))
  })).sort((a, b) => b.vencidos - a.vencidos || b.total - a.total);

  $('tablaAreas').innerHTML = areas.map(p => `<tr>
    <td class="fuerte">${esc(p.area)}</td><td class="num">${numero(p.total)}</td>
    <td class="num${p.vencidos ? ' bajo' : ''}">${numero(p.vencidos)}</td>
    <td class="num">${dias(p.antiguo < 0 ? null : p.antiguo)}</td></tr>`).join('')
    || '<tr><td colspan="4">No hay avisos pendientes.</td></tr>';
}


// ---------- Revision ----------

const textoSap = {
  metodo: () => 'No sale de SAP: compruébelo con el documento vigente. No cambia el puntaje.',
  registro: () => {
    const reportadas = leerAnomalias();
    if (!reportadas) return `En SAP se crearon ${plural(resumen.total, 'aviso', 'avisos')} esta semana. Escriba cuántas anomalías se reportaron para comparar. No cambia el puntaje.`;
    const faltan = reportadas - resumen.total;
    return `${plural(reportadas, 'anomalía reportada', 'anomalías reportadas')} y ${plural(resumen.total, 'aviso creado', 'avisos creados')} en SAP. `
      + (faltan > 0 ? `Hay al menos ${plural(faltan, 'anomalía', 'anomalías')} sin aviso.` : 'La cantidad de avisos alcanza; confirme que correspondan a esas anomalías.')
      + ' No cambia el puntaje.';
  },
  informacion: () => `${numero(resumen.completos)} de ${numero(resumen.total)} avisos tienen todos los datos (${porciento(resumen.completos, resumen.total)}).`,
  atencion: () => `${numero(resumen.dentro)} de ${numero(resumen.evaluables)} avisos se atendieron dentro del plazo (${porciento(resumen.dentro, resumen.evaluables)}).`
};

function opciones(nombre, elegido, etiqueta) {
  return `<fieldset class="segmentos"><legend class="solo-lector">${etiqueta}</legend>${[['cumple', 'Cumple'], ['no', 'No cumple']].map(([valor, texto]) =>
    `<label><input type="radio" name="${nombre}" value="${valor}"${valor === elegido ? ' checked' : ''}><span>${texto}</span></label>`).join('')}</fieldset>`;
}

function pintarRevision(revision) {
  const marcas = revision?.marcas || {};
  const evidencia = revision?.evidencia || {};
  $('puntos').innerHTML = MARCAS.map(m => {
    const sugerencia = resumen.sugerencias[m.id];
    return `<li><div class="criterio-titulo"><strong>${m.nombre}</strong>${sugerencia ? pildora(SUGERENCIAS[sugerencia]) : ''}</div>
      <p class="nota" id="nota-${m.id}"></p>
      <div class="punto-campos">${opciones(m.id, marcas[m.id], m.nombre)}${m.campo ? `<div><label class="etiqueta" for="${m.campo.id}">${m.campo.texto}</label>
        <input class="campo" id="${m.campo.id}" ${m.campo.atributos} value="${esc(evidencia[m.campo.id])}"></div>` : ''}</div></li>`;
  }).join('');
  pintarNotas();

  entrevistas = (revision?.entrevistas || []).map(e => ({ ...e }));
  pintarEntrevistas();
  $('observaciones').value = revision?.observaciones || '';
  $('accionMejora').value = revision?.accionMejora || '';
  $('revisor').value = revision?.revisor || '';
  $('guardado').textContent = revision ? `Guardada el ${fechaHora(revision.actualizado)}` : 'Sin guardar';
  pintarPuntaje();
}

function pintarNotas() {
  for (const { id } of MARCAS) {
    const conSugerencia = id in resumen.sugerencias;
    $(`nota-${id}`).textContent = conSugerencia && !resumen.sugerencias[id] ? 'No hay avisos para calcularlo.'
      : textoSap[id]() + (conSugerencia ? ` Se sugiere "Cumple" desde el ${MINIMO_CUMPLIMIENTO * 100} %.` : '');
  }
}

function pintarEntrevistas() {
  $('entrevistas').innerHTML = entrevistas.map((e, i) => `<div class="entrevista" data-i="${i}">
    <div><label class="etiqueta" for="eArea${i}">Área productiva</label><input class="campo" id="eArea${i}" data-campo="area" maxlength="80" required value="${esc(e.area)}"></div>
    <div><label class="etiqueta" for="eCoord${i}">Coordinador</label><input class="campo" id="eCoord${i}" data-campo="coordinador" maxlength="80" value="${esc(e.coordinador)}"></div>
    <div><label class="etiqueta" for="eRes${i}">¿Conoce el estado?</label><select class="campo" id="eRes${i}" data-campo="resultado">
      <option value="cumple"${e.resultado === 'cumple' ? ' selected' : ''}>Sí</option><option value="no"${e.resultado === 'no' ? ' selected' : ''}>No</option></select></div>
    <button class="btn btn-archivo" type="button" data-quitar="${i}">Quitar</button></div>`).join('');
}

const leerAnomalias = () => $('anomalias').value === '' ? null : Number($('anomalias').value);

const leerMarcas = () => Object.fromEntries(MARCAS
  .map(m => [m.id, $('puntos').querySelector(`input[name="${m.id}"]:checked`)?.value]).filter(([, v]) => v));

function pintarPuntaje() {
  const puntaje = puntajeSemana(leerMarcas(), entrevistas);
  $('kPuntaje').innerHTML = puntaje == null ? '—' : `${puntaje} <small>/ 3</small>`;
  $('nPuntaje').textContent = puntaje == null ? 'Marque la información y la atención'
    : puntaje === 1 && !entrevistas.length ? 'Faltan las entrevistas'
    : `${numero(puntaje / PUNTAJE_MAXIMO * PESO_SEMANAL)} de ${PESO_SEMANAL} puntos del checklist`;
}

function cambioRevision() {
  sinGuardar = true;
  $('guardado').textContent = 'Cambios sin guardar';
  pintarPuntaje();
}

async function guardar() {
  const guardada = semana;
  const { actualizado } = await pedir(`/api/avisos/criterio/${guardada}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      marcas: leerMarcas(), entrevistas,
      evidencia: { documento: $('documento').value, anomalias: leerAnomalias(), fechaReunion: $('fechaReunion').value },
      observaciones: $('observaciones').value, accionMejora: $('accionMejora').value, revisor: $('revisor').value
    })
  });
  if (semana !== guardada) return;
  sinGuardar = false;
  $('guardado').textContent = `Guardada el ${fechaHora(actualizado)}`;
  pintarPuntaje();
}


// ---------- Detalle ----------

function filtrar() {
  const base = $('fVista').value === 'pendientes' ? avisos.filter(a => !a.atendido)
    : $('fVista').value === 'semana' ? deLaSemana
    : deLaSemana.filter(a => a.faltantes.length);
  const puesto = $('fPuesto').value;
  const texto = normalizar($('fBuscar').value);

  vista = base.filter(a => (!puesto || a.puesto_trabajo_resp === puesto)
    && (!texto || normalizar(`${a.notificacion} ${a.orden || ''} ${a.descripcion} ${a.descripcion1} ${a.descripcion2} ${a.ubicacion_tecnica} ${a.autor}`).includes(texto)))
    .sort(porPrioridad);
  pagina = 0;
  pintarAvisos();
}

const atencionDe = a => ATENCION[a.estadoTiempo] || (a.atendido
  ? { clase: 'medio', texto: 'Atendido, sin fecha' } : { clase: '', texto: 'Pendiente, sin plazo' });

function pintarAvisos() {
  const inicio = pagina * POR_PAGINA;
  const filas = vista.slice(inicio, inicio + POR_PAGINA);
  $('conteo').textContent = plural(vista.length, 'aviso', 'avisos');
  $('tablaAvisos').innerHTML = filas.map(a => `<tr>
    <td class="fuerte">${esc(a.notificacion)}<small>${a.clase || 'Otra clase'}</small></td>
    <td>${esc(a.descripcion) || '—'}<small>${esc([a.descripcion1, a.descripcion2].filter(Boolean).join(' · '))}</small></td>
    <td>${esc(a.ubicacion_tecnica) || '—'}<small>${esc(a.puesto_trabajo_resp)}</small></td>
    <td>${esc(a.fecha_Aviso) || '—'} ${esc(a.hora_creacion)}<small>${esc(a.autor)}</small></td>
    <td>${esc(a.prioridad) || '—'}</td>
    <td>${esc(a.orden || 'Sin orden')}</td>
    <td>${pildora(atencionDe(a))}${a.atendido ? '' : `<small>Abierto: ${dias(a.horasAbierto)}</small>`}</td>
    <td>${a.faltantes.join(', ') || '—'}</td></tr>`).join('')
    || '<tr><td colspan="8">No hay avisos con estos filtros.</td></tr>';
  $('rango').textContent = vista.length ? `${inicio + 1} a ${inicio + filas.length} de ${numero(vista.length)}` : '';
  $('btnAnterior').disabled = !pagina;
  $('btnSiguiente').disabled = inicio + POR_PAGINA >= vista.length;
}

function exportar() {
  const filas = [['Aviso', 'Clase', 'Descripción', 'Descripción 1', 'Descripción 2', 'Ubicación técnica', 'Puesto', 'Fecha', 'Hora', 'Autor', 'Prioridad', 'Orden', 'Atención', 'Días abierto', 'Datos faltantes'],
    ...vista.map(a => [a.notificacion, a.clase || 'Otra clase', a.descripcion, a.descripcion1, a.descripcion2, a.ubicacion_tecnica, a.puesto_trabajo_resp, a.fecha_Aviso, a.hora_creacion,
      a.autor, a.prioridad, a.orden, atencionDe(a).texto, a.horasAbierto == null ? '' : Math.floor(a.horasAbierto / 24), a.faltantes.join(', ')])];
  const csv = filas.map(f => f.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n');
  const enlace = document.createElement('a');
  enlace.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
  enlace.download = `avisos-${$('fVista').value}-${semana}.csv`;
  enlace.click();
  URL.revokeObjectURL(enlace.href);
}


// ---------- Inicio ----------

$('filtroSemana').addEventListener('change', e => elegirSemana(e.target.value));
$('filtroDia').addEventListener('change', e => {
  if (e.target.value && e.target.validity.valid && avisos.length) elegirSemana(lunesDe(e.target.value));
});

$('formulario').addEventListener('input', e => {
  const campo = e.target.dataset.campo;
  if (campo) entrevistas[e.target.closest('.entrevista').dataset.i][campo] = e.target.value;
  if (e.target.id === 'anomalias') pintarNotas();
  cambioRevision();
});
$('formulario').addEventListener('submit', e => { e.preventDefault(); conBoton($('btnGuardar'), guardar); });
$('btnEntrevista').addEventListener('click', () => {
  entrevistas.push({ area: '', coordinador: '', resultado: 'cumple' });
  pintarEntrevistas();
  cambioRevision();
  $(`eArea${entrevistas.length - 1}`).focus();
});
$('entrevistas').addEventListener('click', e => {
  if (!e.target.dataset.quitar) return;
  entrevistas.splice(e.target.dataset.quitar, 1);
  pintarEntrevistas();
  cambioRevision();
});
window.addEventListener('beforeunload', e => { if (sinGuardar) e.preventDefault(); });

$('fAgrupar').addEventListener('change', pintarAreas);
for (const id of ['fVista', 'fPuesto', 'fBuscar']) $(id).addEventListener('input', filtrar);
$('btnAnterior').addEventListener('click', () => { pagina--; pintarAvisos(); });
$('btnSiguiente').addEventListener('click', () => { pagina++; pintarAvisos(); });
$('btnCsv').addEventListener('click', exportar);

(async () => {
  try {
    const [iw28, tiempos] = await Promise.all([pedir('/api/iw28/consultar'), pedir('/api/avisos/estado-tiempo')]);
    avisos = unirAvisos(iw28.data, tiempos.data);
    $('lastUpdate').textContent = iw28.lastUpdate || '—';

    const actual = lunesDe(hoyLocal());
    $('filtroDia').max = hoyLocal();
    $('filtroSemana').innerHTML = Array.from({ length: SEMANAS_EN_LISTA }, (_, i) => sumarDias(actual, -7 * i))
      .map(l => `<option value="${l}">${nombreSemana(l)}</option>`).join('');
    $('fPuesto').innerHTML = '<option value="">Todos los puestos</option>'
      + [...new Set(avisos.map(a => a.puesto_trabajo_resp).filter(Boolean))].sort().map(p => `<option>${esc(p)}</option>`).join('');
    pintarAreas();
    // Por defecto la semana anterior: es la que ya se puede evaluar completa
    elegirSemana(sumarDias(actual, -7));
  } catch (error) {
    console.error(error);
    mostrarMensaje(error.message, 'error');
  }
})();
