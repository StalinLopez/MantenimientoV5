const API = 'https://mantenimiento-v5-five.vercel.app/api/pendientes';          // endpoint de tu Flask
const POR_PAGINA = 6;

let datos = [], vista = [], pagina = 1, orden = {k:'fechaCreacion', dir:-1};
const $ = id => document.getElementById(id);
const money = v => v == null ? '—' : '$' + v.toLocaleString('en-US',{minimumFractionDigits:2});
const fmtFecha = s => s ? new Date(s).toLocaleDateString('es-EC',{day:'2-digit',month:'short',year:'numeric'}).replace(/\./g,'') : '—';
const cap = s => s.charAt(0) + s.slice(1).toLowerCase();
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const diaCreacion = d => (d.fechaCreacion || '').slice(0, 10);
const filtroFecha = crearFiltroFecha({ mes: $('f-mes'), dia: $('f-fecha'), alCambiar: () => filtrar() });

async function cargar() {
  try {
    const r = await fetch(API);
    const j = await r.json();

    if (!r.ok || !j.ok) {
      throw new Error(j.error || r.status);
    }

    datos = j.data;
    $('origen').textContent = 'Datos en vivo';

  } catch (e) {
    console.error('No se pudieron cargar los pendientes:', e.message);
    $('origen').textContent = 'Sin conexión con la API';
  }

  const areas = [...new Set(datos.map(d => d.area_trabajo).filter(Boolean))].sort();

  $('f-area').innerHTML =
    '<option value="">Todas las áreas</option>' +
    areas.map(a => `<option>${esc(a)}</option>`).join('');

  const solicitantes = [...new Set(datos.map(d => d.solicitante).filter(Boolean))].sort();

  $('f-solicitante').innerHTML =
    '<option value="">Todos los solicitantes</option>' +
    solicitantes.map(s => `<option>${esc(s)}</option>`).join('');

  filtroFecha.actualizar(datos.map(diaCreacion));

  filtrar();
}


async function modificarPendiente(d) {

  // Solicitar nuevos valores
  const area = prompt('Área de trabajo:', d.area_trabajo);

  if (area === null) return;
      const solicitante = prompt('Solicitante:', d.solicitante);
        if (solicitante === null) return;

  const descripcion = prompt('Descripción:', d.descripcion);

  if (descripcion === null) return;

  const prioridad = prompt(
    'Prioridad (BAJA, MEDIA, ALTA, CRITICA):',
    d.prioridad
  );

  if (prioridad === null) return;

  const estado = prompt(
    'Estado (PENDIENTE, EN PROCESO, COMPLETADO, CANCELADO):',
    d.estado
  );

  if (estado === null) return;

  const costo = prompt('Costo:', d.costo ?? '');

  if (costo === null) return;

  try {

    const respuesta = await fetch(`${API}/${d.id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        area_trabajo: area,
        solicitante:solicitante,
        descripcion: descripcion,
        prioridad: prioridad,
        estado: estado,
        costo: costo === '' ? null : Number(costo)
      })
    });

    const resultado = await respuesta.json();

    if (!respuesta.ok) {
      throw new Error(resultado.error || 'Error al modificar');
    }

    alert('Pendiente actualizado correctamente.');

    // Actualizar registros desde el backend
    await cargar();

  } catch (error) {
    console.error('Error modificando:', error);
    alert(error.message);
  }
}




async function eliminarPendiente(id) {

  try {

    const respuesta = await fetch(`${API}/${id}`, {
      method: 'DELETE'
    });

    const resultado = await respuesta.json();

    if (!respuesta.ok) {
      throw new Error(resultado.error || 'No se pudo eliminar');
    }

    alert('Pendiente eliminado correctamente.');

    // Actualizar registros desde el backend
    await cargar();

  } catch (error) {
    console.error('Error eliminando:', error);
    alert(error.message);
  }
}





function filtrar() {
  const q = $('f-q').value.trim().toLowerCase();
  const area = $('f-area').value;
  const solicitante = $('f-solicitante').value;
  const est = $('f-estado').value;
  const pri = $('f-prio').value;

  vista = datos.filter(d =>
    (!q || String(d.id).includes(q.replace('#', '')) ||
      d.descripcion.toLowerCase().includes(q)) &&
    (!area || d.area_trabajo === area) &&
    (!solicitante || d.solicitante === solicitante) &&
    (!est || d.estado === est) &&
    (!pri || d.prioridad === pri) &&
    filtroFecha.acepta(diaCreacion(d))
  );

  vista.sort((a, b) => {
    const x = a[orden.k] ?? -Infinity;
    const y = b[orden.k] ?? -Infinity;

    return (x > y ? 1 : x < y ? -1 : 0) * orden.dir;
  });

  pagina = 1;
  pintarTotales();
  pintar();
}

// Abiertos = pendientes + en proceso. Cuenta lo filtrado
function pintarTotales() {
  const contar = estado => vista.filter(d => d.estado === estado).length;
  const pendientes = contar('PENDIENTE'), enProceso = contar('EN PROCESO'), cancelados = contar('CANCELADO');

  pintarResumenEstado($('resumenEstado'), [
    { texto: 'Total de registros', valor: vista.length },
    { texto: 'Completados', valor: contar('COMPLETADO'), tono: 'verde', porcentaje: true },
    { texto: 'Abiertos', valor: pendientes + enProceso, tono: 'rojo', porcentaje: true },
    { texto: 'Pendientes', valor: pendientes, tono: 'naranja', porcentaje: true },
    { texto: 'En proceso', valor: enProceso, tono: 'azul', porcentaje: true },
    ...(cancelados ? [{ texto: 'Cancelados', valor: cancelados, porcentaje: true }] : [])
  ]);
}


function pintar(){
  const total = vista.length;
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const ini = (pagina - 1) * POR_PAGINA;
  const filas = vista.slice(ini, ini + POR_PAGINA);

  $('count').textContent = total + ' registros';

  $('tbody').innerHTML = filas.length ? filas.map(d => `
    <tr>
      <td class="id">#${String(d.id).padStart(3,'0')}</td>
      <td><b>${esc(d.area_trabajo)}</b></td>
      <td><b>${esc(d.solicitante)}</b></td>
      <td class="desc">${esc(d.descripcion)}</td>
      <td>${money(d.costo)}</td>
      <td><span class="pill p-${d.prioridad}">${cap(d.prioridad)}</span></td>
      <td><span class="pill e-${d.estado.replace(' ','-')}">${cap(d.estado)}</span></td>
      <td>${fmtFecha(d.fechaCreacion)}</td>

      <td class="acciones">
        <button class="eye" data-id="${d.id}" title="Ver detalle">👁</button>

        <button class="editar" data-id="${d.id}" title="Modificar">✏️</button>

        <button class="eliminar" data-id="${d.id}" title="Eliminar">🗑️</button>
      </td>
    </tr>
  `).join('') : `
    <tr>
      <td colspan="9" class="empty">
        No hay registros con esos filtros.
      </td>
    </tr>
  `;

  $('rango').textContent = total
    ? `Mostrando ${ini + 1}–${ini + filas.length} de ${total} registros`
    : 'Sin registros';

  let p = `<button ${pagina === 1 ? 'disabled' : ''} data-p="${pagina - 1}">‹</button>`;

  for(let i = 1; i <= paginas; i++){
    p += `<button class="${i === pagina ? 'on' : ''}" data-p="${i}">${i}</button>`;
  }

  p += `<button ${pagina === paginas ? 'disabled' : ''} data-p="${pagina + 1}">›</button>`;

  $('pager').innerHTML = p;
}


['f-q','f-area','f-solicitante','f-estado','f-prio'].forEach(id => $(id).addEventListener('input', filtrar));
$('limpiar').onclick = () => { ['f-q','f-area','f-solicitante','f-estado','f-prio'].forEach(id => $(id).value = ''); filtroFecha.limpiar(); filtrar(); };
$('pager').onclick = e => { const b = e.target.closest('button'); if(b && !b.disabled){ pagina = +b.dataset.p; pintar(); } };
document.querySelector('thead').onclick = e => {
  const th = e.target.closest('th.s'); if(!th) return;
  orden = {k: th.dataset.k, dir: orden.k === th.dataset.k ? -orden.dir : 1};
  filtrar();
};


$('tbody').onclick = async e => {

  // IDENTIFICAR EL REGISTRO
  const b = e.target.closest('button');
  if (!b) return;

  const d = datos.find(x => x.id == b.dataset.id);
  if (!d) return;

  // VER DETALLE
  if (b.classList.contains('eye')) {

    $('dl').innerHTML = [
      ['ID','#'+d.id],
      ['Área',d.area_trabajo],
      ['Solicitante',d.solicitante],
      ['Descripción',d.descripcion],
      ['Costo aprox.',money(d.costo)],
      ['Prioridad',cap(d.prioridad)],
      ['Estado',cap(d.estado)],
      ['Creación',fmtFecha(d.fechaCreacion)]
    ]
    .map(([k,v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`)
    .join('');

    $('dlg').showModal();
    return;
  }

  // MODIFICAR
  if (b.classList.contains('editar')) {
    modificarPendiente(d);
    return;
  }

  // ELIMINAR
  if (b.classList.contains('eliminar')) {

    if (!confirm(`¿Deseas eliminar el pendiente #${d.id}?`)) {
      return;
    }

    await eliminarPendiente(d.id);
    return;
  }

};



$('cerrar').onclick = () => $('dlg').close();
$('csv').onclick = () => {
  const cab = ['ID','Área','Solicitante','Descripción','Costo','Prioridad','Estado','Fecha de creación'];
  const f = vista.map(d => [d.id,d.area_trabajo,d.solicitante,d.descripcion,d.costo ?? '',d.prioridad,d.estado,(d.fechaCreacion||'').slice(0,10)]);
  const csv = [cab,...f].map(r => r.map(c => '"' + String(c).replace(/"/g,'""') + '"').join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], {type:'text/csv;charset=utf-8'}));
  a.download = 'pendientes.csv'; a.click();
};

cargar();




const dlgNuevo = $('dlg-nuevo'), formNuevo = $('form-nuevo');

$('nuevo').onclick = () => { formNuevo.reset(); $('n-error').hidden = true; dlgNuevo.showModal(); };
$('n-cancelar').onclick = () => dlgNuevo.close();

formNuevo.onsubmit = async e => {
  e.preventDefault();
  const num = id => $(id).value === '' ? null : Number($(id).value);
  const body = {
    area_trabajo: $('n-area').value.trim(),
    solicitante: $('n-user').value.trim(),
    descripcion: $('n-desc').value.trim(),
    costo: num('n-aprox'),
    prioridad: $('n-prio').value,
    estado: $('n-estado').value
  };
  try {
    const r = await fetch(API, {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body)});
    const j = await r.json();
    if (!r.ok || !j.ok) throw new Error(j.error || 'No se pudo guardar.');
    dlgNuevo.close();
    cargar();                      // recarga la tabla y los totales
  } catch (err) {
    $('n-error').textContent = err.message;
    $('n-error').hidden = false;
  }
};


