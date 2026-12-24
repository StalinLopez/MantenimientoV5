// =====================================================
// RESUMEN Y REPORTE DE EVIDENCIAS
// =====================================================

let filas = [];
let revisiones = [];
let filaPorOrden = new Map();
let cargaActual = 0;
let periodo;

async function cargarResumen() {
  const elegido = leerPeriodo();
  const turno = ++cargaActual;
  mostrarMensaje(`Consultando SAP: ${elegido.nombre}…`, 'cargando');
  $('btnReporte').disabled = true;

  const datos = await cargarConRevisiones(elegido);
  if (turno !== cargaActual) return;   // ya se eligio otro mes o dia

  periodo = elegido;
  filas = datos.filas;
  revisiones = datos.revisiones;
  filaPorOrden = new Map(filas.map(f => [f.orden.orden, f]));

  $('lastUpdate').textContent = fechaHora(datos.actualizado);
  $('btnReporte').disabled = false;
  mostrarMensaje('');
  pintarIndicadores();
  pintarCriterios();
  pintarLineas();
  pintarMejoras();
}

function pintarIndicadores() {
  const r = resumenRevisiones(revisiones);
  const preventivas = filas.filter(f => !f.autonoma).length;

  $('kPreventivas').textContent = numero(preventivas);
  $('kAutonomas').textContent = `Además hay ${numero(filas.length - preventivas)} de mantenimiento autónomo`;
  $('kMuestra').textContent = numero(r.muestra);
  $('kPendientes').textContent = r.muestra
    ? `${plural(r.revisadas, 'revisada', 'revisadas')} · ${plural(r.muestra - r.revisadas, 'pendiente', 'pendientes')}`
    : 'Elija órdenes para empezar';
  $('kPorcentaje').textContent = r.porcentaje == null ? '—' : `${numero(r.porcentaje, 1)} %`;
  $('kCumplen').textContent = r.revisadas ? `${r.cumplen} de ${plural(r.revisadas, 'orden revisada', 'órdenes revisadas')}` : 'Aún no hay órdenes revisadas';
  const conPuntaje = periodo.mesCompleto && r.puntaje != null;
  $('kPuntaje').innerHTML = !conPuntaje ? '—' : `${r.puntaje} <small>/ ${PUNTAJE_MAXIMO}</small>`;
  $('kPonderado').textContent = !periodo.mesCompleto ? 'El puntaje es mensual: elija un mes completo'
    : !conPuntaje
    ? 'Se obtiene de sus marcas, no de SAP'
    : `${numero(r.ponderado, 2)} de ${PESO_CRITERIO} puntos` + (r.revisadas < r.muestra ? ' · parcial' : '');
}

function contarMarcas(id) {
  const c = { cumple: 0, no: 0, na: 0, falta: 0 };
  for (const r of revisiones) c[r.marcas[id] || 'falta']++;
  return c;
}

function pintarCriterios() {
  // Lo que dice SAP se cuenta en la muestra; sin muestra, en todo el mes
  const enMuestra = revisiones.map(r => filaPorOrden.get(r.orden)).filter(Boolean);
  const base = enMuestra.length ? enMuestra : filas.filter(f => !f.autonoma);
  $('baseCriterios').textContent = enMuestra.length
    ? 'Sugerencias de SAP sobre las órdenes de la muestra'
    : 'Sin muestra: sugerencias de SAP sobre todas las preventivas del período';

  let fase = '';
  $('tablaCriterios').innerHTML = CRITERIOS.map(c => {
    const sap = { cumple: 0, no: 0, na: 0, revisar: 0 };
    for (const f of base) sap[f.criterios[c.id].sugerencia]++;
    const m = contarMarcas(c.id);
    const titulo = c.fase === fase ? '' : `<tr class="fase"><th colspan="9" scope="rowgroup">${fase = c.fase}</th></tr>`;
    return `${titulo}<tr>
      <td class="fuerte">${c.nombre}</td><td class="nota">${c.fuente}</td>
      <td class="num ok">${numero(sap.cumple)}</td><td class="num bajo">${numero(sap.no)}</td><td class="num">${numero(sap.na)}</td><td class="num medio">${numero(sap.revisar)}</td>
      <td class="num separado ok">${m.cumple}</td><td class="num bajo">${m.no}</td><td class="num">${m.na} / ${m.falta}</td>
    </tr>`;
  }).join('');
}

function pintarLineas() {
  const porOrden = new Map(revisiones.map(r => [r.orden, r]));
  const lineas = [...agrupar(filas.filter(f => !f.autonoma || porOrden.has(f.orden.orden)), f => f.linea)].map(([linea, lista]) => ({
    linea, total: lista.length, ...resumenRevisiones(lista.map(f => porOrden.get(f.orden.orden)).filter(Boolean))
  })).sort((a, b) => b.muestra - a.muestra || b.total - a.total);

  $('tablaLineas').innerHTML = lineas.map(l => `<tr>
    <td class="fuerte"><a href="ordenes.html?linea=${encodeURIComponent(l.linea)}">${esc(l.linea)}</a></td>
    <td class="num">${numero(l.total)}</td><td class="num">${l.muestra}</td>
    <td class="num">${l.revisadas}</td><td class="num">${l.cumplen}</td>
  </tr>`).join('') || '<tr><td colspan="5">No hay órdenes preventivas en este período.</td></tr>';
}

function pintarMejoras() {
  const conMejora = revisiones.filter(r => r.accionMejora);
  const conPda = revisiones.filter(r => r.evidencias.some(e => e.tipo === 'PDA')).length;
  const conFoto = revisiones.filter(r => r.evidencias.some(e => e.tipo !== 'PDA')).length;

  $('conteoEvidencias').textContent = `${plural(conPda, 'orden con PDA', 'órdenes con PDA')} · ${conFoto} con fotos`;
  $('listaMejoras').innerHTML = conMejora.map(r => `<li>
    <a href="orden.html?orden=${r.orden}">${r.orden}</a>
    <span class="nota">${esc(filaPorOrden.get(r.orden)?.orden.descripcionEquipo || '')}</span>
    <p>${esc(r.accionMejora)}</p></li>`).join('')
    || '<li class="nota">Aún no hay acciones de mejora anotadas en las órdenes de este período.</li>';
}


// ---------- Reporte para imprimir o guardar en PDF ----------

async function generarReporte() {
  if (!revisiones.length) throw new Error('Elija al menos una orden para la muestra antes de generar el reporte.');

  const r = resumenRevisiones(revisiones);
  const MARCA = { cumple: 'Cumple', no: 'No cumple', na: 'No aplica' };

  const bloques = await Promise.all(revisiones.map(async rev => {
    const f = filaPorOrden.get(rev.orden);
    const fotos = await Promise.all(rev.evidencias.filter(e => e.mime.startsWith('image/')).map(async e =>
      `<figure><img src="${await Almacen.url(e.id)}" alt=""><figcaption>${TIPOS_EVIDENCIA[e.tipo]}</figcaption></figure>`));
    const documentos = rev.evidencias.filter(e => !e.mime.startsWith('image/')).map(e => esc(e.nombre));

    return `<section class="reporte-orden">
      <h2>Orden ${rev.orden} · ${RESULTADOS[resultadoRevision(rev).estado].texto}</h2>
      ${f ? `<p>${esc(f.orden.descripcion)}. ${esc(f.orden.descripcionEquipo)}, ${esc(f.linea)}</p>` : ''}
      <table><thead><tr><th>Característica</th><th>Resultado</th><th>Dato de SAP</th><th>Observación</th></tr></thead><tbody>
      ${CRITERIOS.map(c => `<tr><td>${c.nombre}</td><td>${MARCA[rev.marcas[c.id]] || 'Sin marcar'}</td>
        <td>${f && c.id !== 'capex' ? esc(f.criterios[c.id].texto) : ''}</td><td>${esc(rev.observaciones[c.id] || '')}</td></tr>`).join('')}
      </tbody></table>
      ${rev.accionMejora ? `<p><strong>Acción de mejora:</strong> ${esc(rev.accionMejora)}</p>` : ''}
      ${documentos.length ? `<p><strong>Documentos adjuntos:</strong> ${documentos.join(', ')}</p>` : ''}
      ${fotos.length ? `<div class="reporte-fotos">${fotos.join('')}</div>` : ''}
      ${rev.revisor ? `<p>Revisado por ${esc(rev.revisor)}, ${fechaHora(rev.actualizado)}</p>` : ''}
    </section>`;
  }));

  $('reporte').innerHTML = `<h1>Mantenimiento preventivo · ${periodo.nombre}</h1>
    <p>${plural(r.muestra, 'orden', 'órdenes')} en la muestra, ${plural(r.revisadas, 'revisada', 'revisadas')}, ${plural(r.cumplen, 'cumple', 'cumplen')}${r.puntaje == null ? '.' : !periodo.mesCompleto ? ` (${numero(r.porcentaje, 1)} %).`
      : ` (${numero(r.porcentaje, 1)} %). Puntaje según el checklist: ${r.puntaje} de ${PUNTAJE_MAXIMO}, equivale a ${numero(r.ponderado, 2)} de ${PESO_CRITERIO}.`}
    ${r.revisadas < r.muestra ? 'Resultado parcial: faltan órdenes por revisar.' : ''}</p>${bloques.join('')}`;

  // Esperar las fotos: si no, salen en blanco
  await Promise.all([...$('reporte').querySelectorAll('img')].map(img => img.decode().catch(() => {})));
  window.print();
}


iniciarPagina(async () => {
  const recargar = () => cargarResumen().catch(e => mostrarMensaje(e.message, 'error'));
  prepararPeriodo(await traerOrdenes(), recargar);
  $('btnReporte').addEventListener('click', () => conBoton($('btnReporte'), generarReporte));
  await cargarResumen();
});
