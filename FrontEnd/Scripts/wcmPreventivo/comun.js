// =====================================================
// FUNCIONES COMUNES DE LAS PAGINAS WCM PREVENTIVO
// =====================================================

const $ = id => document.getElementById(id);

const esc = t => String(t ?? '').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const numero = (v, decimales = 0) => v == null ? '—'
  : v.toLocaleString('es-EC', { minimumFractionDigits: decimales, maximumFractionDigits: decimales });

const dinero = v => v == null ? '—' : `${v < 0 ? '-' : ''}$ ${numero(Math.abs(v), 2)}`;

const nombreMes = mes => {
  const t = new Date(`${mes}-01T12:00:00`).toLocaleDateString('es-EC', { month: 'long', year: 'numeric' }).replace(' de ', ' ');
  return t[0].toUpperCase() + t.slice(1);
};

const fechaHora = f => f ? new Date(f).toLocaleString('es-EC', {
  timeZone: 'America/Guayaquil', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false
}).replace(',', '') : 'Sin fecha';

const SUGERENCIAS = {
  cumple:  { clase: 'ok',    texto: 'SAP sugiere: cumple' },
  no:      { clase: 'bajo',  texto: 'SAP sugiere: no cumple' },
  na:      { clase: 'info',  texto: 'SAP sugiere: no aplica' },
  revisar: { clase: 'medio', texto: 'Comprobar en SAP' }
};

// La lista CAPEX se lleva en el portal, no viene de SAP
const SUGERENCIAS_CAPEX = {
  cumple: { clase: 'ok',   texto: 'Lista CAPEX: cumple' },
  no:     { clase: 'bajo', texto: 'Lista CAPEX: no cumple' },
  na:     { clase: 'info', texto: 'Lista CAPEX: no aplica' }
};

const RESULTADOS = {
  fuera:     { clase: '',      texto: 'Sin elegir' },
  pendiente: { clase: 'medio', texto: 'Pendiente' },
  cumple:    { clase: 'ok',    texto: 'Cumple' },
  no:        { clase: 'bajo',  texto: 'No cumple' }
};

const TIPOS_EVIDENCIA = { ANTES: 'Foto antes', DESPUES: 'Foto después', PDA: 'PDA' };

const pildora = ({ clase, texto }) => `<span class="pildora ${clase}">${texto}</span>`;


// ---------- Mensajes ----------

// tipo: 'cargando' | 'error' | 'aviso' | 'ok'
function mostrarMensaje(texto, tipo = 'ok') {
  const caja = $('mensaje');
  caja.textContent = texto;
  caja.className = `mensaje ${tipo}`;
  caja.hidden = !texto;
}

// Ejecuta una accion con el boton bloqueado y muestra el error si falla
async function conBoton(boton, accion) {
  boton.disabled = true;
  try {
    await accion();
  } catch (error) {
    console.error(error);
    mostrarMensaje(error.message, 'error');
    $('mensaje').scrollIntoView({ block: 'nearest' });
  } finally {
    boton.disabled = false;
  }
}


// ---------- Mes o dia elegido ----------

const TODOS_LOS_MESES = 'todos';

// Lo que esta elegido en los filtros. El dia, si hay, siempre es del mes elegido
function leerPeriodo() {
  const mes = $('filtroMes').value;
  const dia = $('filtroDia').value;
  const todos = mes === TODOS_LOS_MESES;
  return {
    dia,
    meses: todos ? [...$('filtroMes').options].map(o => o.value).filter(m => m !== TODOS_LOS_MESES) : [mes],
    mesCompleto: !dia && !todos,   // el puntaje del checklist es mensual
    nombre: dia ? fechaCorta(dia) : todos ? 'Todos los meses' : nombreMes(mes),
    archivo: dia || mes
  };
}

// Se recuerda al pasar de una pagina a otra
function prepararPeriodo(ordenes, alCambiar) {
  const meses = mesesDisponibles(ordenes);
  if (!meses.length) throw new Error('No hay órdenes preventivas cargadas hasta este mes.');

  const pedido = new URLSearchParams(location.search).get('mes') || sessionStorage.getItem('wcm-mes');
  // Por defecto el mes anterior: es el que ya se puede evaluar completo
  const mes = pedido === TODOS_LOS_MESES || meses.includes(pedido) ? pedido
    : meses.find(m => m < hoyLocal().slice(0, 7)) || meses[0];
  const dia = sessionStorage.getItem('wcm-dia') || '';

  $('filtroMes').innerHTML = `<option value="${TODOS_LOS_MESES}">Todos los meses</option>`
    + meses.map(m => `<option value="${m}">${nombreMes(m)}</option>`).join('');
  $('filtroMes').value = mes;
  $('filtroDia').min = `${meses.at(-1)}-01`;
  $('filtroDia').max = ultimoDiaDe(meses[0]);
  $('filtroDia').value = dia.startsWith(mes) ? dia : '';

  const guardar = () => {
    sessionStorage.setItem('wcm-mes', $('filtroMes').value);
    sessionStorage.setItem('wcm-dia', $('filtroDia').value);
    $('btnQuitarDia').hidden = !$('filtroDia').value;
  };
  const cambiar = () => { guardar(); alCambiar(); };

  $('filtroMes').addEventListener('change', () => { $('filtroDia').value = ''; cambiar(); });
  $('filtroDia').addEventListener('change', () => {
    const elegido = $('filtroDia').value.slice(0, 7);
    if (!$('filtroDia').validity.valid) return;   // fecha a medio escribir
    if (elegido && !meses.includes(elegido)) {
      $('filtroDia').value = sessionStorage.getItem('wcm-dia');   // sigue lo que ya se ve
      mostrarMensaje(`No hay órdenes preventivas en ${nombreMes(elegido).toLowerCase()}.`, 'aviso');
      return;
    }
    if (elegido) $('filtroMes').value = elegido;
    cambiar();
  });
  $('btnQuitarDia').addEventListener('click', () => { $('filtroDia').value = ''; cambiar(); });
  guardar();
}

// Con un dia elegido, solo las revisiones de las ordenes de ese dia
function revisionesDeFilas(revisiones, filas, periodo) {
  if (!periodo.dia) return revisiones;
  const delDia = new Set(filas.map(f => f.orden.orden));
  return revisiones.filter(r => delDia.has(r.orden));
}

// Datos de SAP y revisiones del periodo. Con lineas criticas definidas se muestran
// solo esas, mas las ordenes de otras lineas que ya estaban en la muestra.
async function cargarConRevisiones(periodo) {
  const [datos, todas] = await Promise.all([
    cargarMeses(periodo.meses, Almacen.parametros()), Almacen.revisionesDe(periodo.meses)]);
  const delPeriodo = datos.filas.filter(f => f.orden.fechaPlanilla.startsWith(periodo.dia));
  const revisiones = revisionesDeFilas(todas, delPeriodo, periodo);

  const criticas = Almacen.parametros().lineasCriticas;
  const enMuestra = new Set(revisiones.map(r => r.orden));
  const filas = criticas.length
    ? delPeriodo.filter(f => criticas.includes(f.linea) || enMuestra.has(f.orden.orden))
    : delPeriodo;
  return { filas, revisiones, actualizado: datos.actualizado };
}

// Tipo de mantenimiento: por actividad PM
const esDelTipo = (fila, tipo) => !tipo || (tipo === 'autonomo') === fila.autonoma;


// ---------- Inicio de cada pagina ----------

async function mostrarAvisoGuardado() {
  const caja = $('avisoGuardado');

  if (Almacen.esLocal()) {
    caja.textContent = 'Las revisiones se están guardando solo en este navegador. Para compartirlas, publique el backend y ejecute tablas.sql en Neon.';
    caja.hidden = false;
    return;
  }

  const cantidad = await Almacen.cantidadPorPasar().catch(() => 0);
  caja.hidden = !cantidad;
  if (!cantidad) return;

  caja.innerHTML = `Hay ${plural(cantidad, 'revisión guardada', 'revisiones guardadas')} solo en este navegador.
    <button class="btn-texto" type="button">Pasar a la base de datos</button>`;
  const boton = caja.querySelector('button');
  boton.addEventListener('click', () => conBoton(boton, async () => {
    const omitidas = await Almacen.pasarAlServidor();
    if (omitidas) alert(`${plural(omitidas, 'orden ya tenía', 'órdenes ya tenían')} revisión en la base de datos y no se cambiaron.`);
    location.reload();
  }));
}

async function iniciarPagina(cargar) {
  $('btnActualizar')?.addEventListener('click', async () => {
    await borrarCache();
    location.reload();
  });

  mostrarMensaje('Consultando los datos de SAP…', 'cargando');
  try {
    await Almacen.iniciar();
    await mostrarAvisoGuardado();
    await cargar();
  } catch (error) {
    console.error(error);
    mostrarMensaje(error.message, 'error');
  }
}
