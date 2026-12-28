// =====================================================
// TRAZABILIDAD CAPEX: MATERIALES DE MB51
// =====================================================
// Movimientos cuyo "Texto cab.documento" contiene CAPEX, en cualquier posicion.

const POR_PAGINA = 25;
const SIN_CODIGO = 'Sin código';

let movimientos = [];
let vista = [];
let pagina = 1;

// "CAPEX E001MQ250316" y "EGRESO E001MQ250305 CAPEX": el codigo mezcla letras y numeros
function medidaInversion(texto) {
  return texto.toUpperCase().split(/[^A-Z0-9-]+/)
    .find(p => !p.includes('CAPEX') && /[A-Z]/.test(p) && (p.match(/\d/g) || []).length >= 4) || SIN_CODIGO;
}

// MB51 en Neon no trae la clase de movimiento: se usa el signo de la cantidad
const esIngreso = m => m.cantidad > 0;

const filtroFecha = crearFiltroFecha({ mes: $('filtroMes'), dia: $('filtroDia'), alCambiar: () => filtrar() });


// ---------- Carga ----------

async function cargarCapex() {
  // "buscar" tambien mira otras columnas: aqui se deja solo el texto de cabecera
  const { data, actualizado } = await traerTabla('mb51', { buscar: 'capex' });
  movimientos = data
    .filter(m => /capex/i.test(m.texto_cabecera_documento || ''))
    .map(m => ({ ...m, fecha: (m.fecha_contabilizacion || '').slice(0, 10), medida: medidaInversion(m.texto_cabecera_documento) }));

  $('lastUpdate').textContent = fechaHora(actualizado);
  filtroFecha.actualizar(movimientos.map(m => m.fecha));
  $('filtroMedida').innerHTML = '<option value="">Todas</option>'
    + [...new Set(movimientos.map(m => m.medida))].sort().map(v => `<option>${esc(v)}</option>`).join('');
  $('btnExportar').disabled = false;
  filtrar();

  if (movimientos.length) mostrarMensaje('');
  else mostrarMensaje('MB51 no tiene movimientos con CAPEX en "Texto cab.documento". Revise que la descarga de MB51 incluya esos ingresos.', 'aviso');
}


// ---------- Filtros y tabla ----------

function filtrar() {
  const tipo = $('filtroMovimiento').value;
  const medida = $('filtroMedida').value;
  const buscar = normalizar($('buscar').value);

  vista = movimientos.filter(m => filtroFecha.acepta(m.fecha)
    && (!tipo || (tipo === 'ingreso') === esIngreso(m))
    && (!medida || m.medida === medida)
    && (!buscar || normalizar([m.material, m.texto_breve_material, m.documento_material, m.orden, m.texto_cabecera_documento].join(' ')).includes(buscar)));
  pagina = 1;
  pintar();
}

function pintar() {
  const importe = lista => dinero(redondear(lista.reduce((s, m) => s + Math.abs(m.importe_moneda_local || 0), 0)));
  $('tMovimientos').textContent = numero(vista.length);
  $('tMedidas').textContent = numero(new Set(vista.map(m => m.medida).filter(v => v !== SIN_CODIGO)).size);
  $('tIngresos').textContent = importe(vista.filter(esIngreso));
  $('tSalidas').textContent = importe(vista.filter(m => !esIngreso(m)));

  const paginas = Math.max(1, Math.ceil(vista.length / POR_PAGINA));
  $('tablaCapex').innerHTML = vista.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA).map(m => `<tr>
    <td>${fechaCorta(m.fecha)}</td>
    <td>${esIngreso(m) ? '<span class="pildora ok">Ingreso</span>' : '<span class="pildora info">Salida</span>'}</td>
    <td>${esc(m.texto_breve_material || '—')}<small>${esc(m.material)}</small></td>
    <td class="num">${numero(m.cantidad, Number.isInteger(m.cantidad) ? 0 : 2)}</td>
    <td class="num">${numero(m.importe_moneda_local, 2)}</td>
    <td class="fuerte">${esc(m.medida)}</td>
    <td>${esc(m.texto_cabecera_documento)}</td>
    <td>${esc(m.documento_material || '—')}</td>
    <td>${esc(m.orden || '—')}</td></tr>`).join('')
    || '<tr><td colspan="9">Ningún movimiento coincide con los filtros.</td></tr>';

  $('conteo').textContent = `${numero(vista.length)} de ${numero(movimientos.length)} movimientos · página ${pagina} de ${paginas}`;
  $('btnAnterior').disabled = pagina === 1;
  $('btnSiguiente').disabled = pagina === paginas;
}


// ---------- Exportar a Excel (CSV) ----------

function exportar() {
  const decimal = v => v == null ? '' : String(v).replace('.', ',');
  // Un texto que empieza con = + - @ Excel lo ejecutaria como formula
  const texto = v => `"${String(v ?? '').replace(/^(?=[=+\-@\t])/, "'").replace(/"/g, '""')}"`;

  const titulos = ['Fecha contab.', 'Movimiento', 'Material', 'Descripción', 'Cantidad', 'Importe', 'Medida de inversión', 'Texto cab.documento', 'Documento', 'Orden', 'Almacén'];
  const lineas = vista.map(m => [fechaCorta(m.fecha), esIngreso(m) ? 'Ingreso' : 'Salida', texto(m.material), texto(m.texto_breve_material),
    decimal(m.cantidad), decimal(m.importe_moneda_local), texto(m.medida), texto(m.texto_cabecera_documento),
    texto(m.documento_material), texto(m.orden), texto(m.almacen)].join(';'));

  // El BOM hace que Excel reconozca las tildes
  const archivo = new Blob(['\ufeff' + [titulos.map(texto).join(';'), ...lineas].join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const enlace = document.createElement('a');
  enlace.href = URL.createObjectURL(archivo);
  enlace.download = 'trazabilidad_capex.csv';
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(enlace.href), 1000);
}


// ---------- Eventos ----------

for (const id of ['filtroMovimiento', 'filtroMedida']) $(id).addEventListener('change', filtrar);
$('buscar').addEventListener('input', filtrar);
$('btnLimpiar').addEventListener('click', () => {
  for (const id of ['filtroMovimiento', 'filtroMedida', 'buscar']) $(id).value = '';
  filtroFecha.limpiar();
  filtrar();
});
$('btnAnterior').addEventListener('click', () => { pagina--; pintar(); });
$('btnSiguiente').addEventListener('click', () => { pagina++; pintar(); });
$('btnExportar').addEventListener('click', exportar);
$('btnActualizar').addEventListener('click', async () => { await borrarCache(); location.reload(); });

cargarCapex().catch(error => {
  console.error(error);
  mostrarMensaje(error.message, 'error');
});
