// =====================================================
// PAGINA PLAN SEMANAL DE CALIBRACION
// =====================================================

let instrumentos = [];
let conDetalle = new Set();   // ordenes que Metrologia puede abrir

const claveSemana = i => `${i.anio}-${String(i.semana).padStart(2, '0')}`;
const nombreSemana = clave => `Semana ${clave.slice(5)} · ${clave.slice(0, 4)}`;

function pintar() {
  const semana = $('filtroSemana').value;
  const area = $('filtroArea').value;
  const estado = $('filtroEstado').value;
  const texto = normalizar($('filtroTexto').value);

  // El estado filtra solo la tabla: si filtrara el resumen, siempre daria 0 o 100 %
  const base = instrumentos.filter(i => (!semana || claveSemana(i) === semana) && (!area || i.area === area)
    && normalizar(`${i.orden} ${i.plan} ${i.codigo} ${i.tipo} ${i.maquina} ${i.observacion}`).includes(texto));
  const r = cumplimientoPlan(base);
  $('kTotal').textContent = numero(r.total);
  $('kSinMarcar').textContent = r.sin ? `${numero(r.sin)} sin marcar en el Excel` : 'Todos marcados en el Excel';
  $('kCumplimiento').textContent = porcentajePlan(r);
  $('kRealizados').textContent = `${numero(r.si)} de ${plural(r.si + r.no, 'marcado', 'marcados')}`;
  $('kNoRealizados').textContent = numero(r.no);

  $('tablaSemanas').innerHTML = [...agrupar(base, claveSemana)].map(([clave, lista]) => {
    const s = cumplimientoPlan(lista);
    return `<tr><td><button class="btn-texto enlace" type="button" data-semana="${clave}">${nombreSemana(clave)}</button></td>
      <td class="num">${s.total}</td><td class="num">${s.si}</td><td class="num">${s.no}</td><td class="num">${s.sin}</td>
      <td class="num">${porcentajePlan(s)}</td></tr>`;
  }).join('') || '<tr><td colspan="6">No hay instrumentos con estos filtros.</td></tr>';

  const lista = base.filter(i => !estado || estadoPlan(i).id === estado);
  $('tablaPlan').innerHTML = lista.map(i => `<tr>
    <td class="fuerte">${esc(i.codigo || '—')}<small>${esc(i.tipo || '')}</small></td>
    <td>${esc(i.maquina || '—')}<small>${esc(i.area || '')}</small></td>
    <td>${conDetalle.has(i.orden) ? `<a href="orden.html?orden=${encodeURIComponent(i.orden)}">${esc(i.orden)}</a>` : esc(i.orden || '—')}<small>${i.plan ? `Plan ${esc(i.plan)}` : ''}</small></td>
    <td>${i.frecuencia == null ? '—' : i.frecuencia === 1 ? '1 mes' : `${conComa(i.frecuencia)} meses`}</td>
    <td>${fechaCorta(i.fecha)}<small>Semana ${i.semana}${i.dia ? `, ${esc(i.dia)}` : ''}</small></td>
    <td>${fechaCorta(i.proxima)}</td>
    <td>${pildora(estadoPlan(i))}${i.observacion ? `<small>${esc(i.observacion)}</small>` : ''}</td>
  </tr>`).join('') || '<tr><td colspan="7">No hay instrumentos con estos filtros.</td></tr>';
  $('piePlan').textContent = `${numero(lista.length)} de ${plural(instrumentos.length, 'instrumento', 'instrumentos')} del Excel`;
}

const opciones = (primera, pares) => `<option value="">${primera}</option>`
  + pares.map(([valor, texto]) => `<option value="${esc(valor)}">${esc(texto)}</option>`).join('');

(async () => {
  try {
    const { data, actualizado } = await pedir('/api/metrologia/plan-semanal');
    if (!data.length) {
      mostrarMensaje('Todavía no se ha cargado el Excel del plan semanal. Ejecute PLAN_CALIBRACION.vbs en su PC.', 'aviso');
      return;
    }
    instrumentos = data;
    $('lastUpdate').textContent = fechaHora(actualizado);

    $('filtroSemana').innerHTML = opciones('Todas', [...new Set(data.map(claveSemana))].map(c => [c, nombreSemana(c)]));
    $('filtroArea').innerHTML = opciones('Todas', [...new Set(data.map(i => i.area).filter(Boolean))].sort().map(a => [a, a]));
    $('filtroEstado').innerHTML = opciones('Todos', Object.values(ESTADOS_PLAN).map(e => [e.id, e.texto]));
    for (const id of ['filtroSemana', 'filtroArea', 'filtroEstado']) $(id).addEventListener('change', pintar);
    $('filtroTexto').addEventListener('input', pintar);
    $('tablaSemanas').addEventListener('click', e => {
      const boton = e.target.closest('[data-semana]');
      if (!boton) return;
      $('filtroSemana').value = boton.dataset.semana;
      pintar();
    });

    mostrarMensaje('');
    $('contenidoPlan').hidden = false;
    pintar();

    // Solo para enlazar la orden: si SAP no responde, el plan se ve igual
    const sap = await pedir('/api/metrologia/consultar').catch(() => ({ data: [] }));
    conDetalle = new Set(sap.data.map(o => o.orden));
    pintar();
  } catch (error) {
    console.error(error);
    mostrarMensaje(error.message, 'error');
  }
})();
