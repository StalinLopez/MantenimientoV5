const API = 'https://mantenimiento-v5-five.vercel.app/api/pendientes';          // endpoint de tu Flask
const POR_PAGINA = 6;

const EJEMPLO = [
 [24,'Mantenimiento','Cambio de rodamientos en línea 2',1250,null,'ALTA','PENDIENTE','2026-12-08'],
 [23,'Producción','Calibración de llenadora PET',480,465,'CRITICA','EN PROCESO','2026-12-07'],
 [22,'Logística','Reparación de montacargas #04',875,null,'MEDIA','PENDIENTE','2026-12-06'],
 [21,'Calidad','Reposición de insumos de laboratorio',320,310,'BAJA','COMPLETADO','2026-12-05'],
 [20,'Seguridad','Inspección de tableros eléctricos',640,null,'ALTA','EN PROCESO','2026-12-04'],
 [19,'Servicios Generales','Adecuación de luminarias en bodega',560,525,'MEDIA','COMPLETADO','2026-12-03'],
 [18,'Mantenimiento','Lubricación de transportadores',150,140,'BAJA','COMPLETADO','2026-12-02'],
 [17,'Producción','Cambio de filtros de aire',290,null,'MEDIA','PENDIENTE','2026-12-01']
].map(a=>({id:a[0],area:a[1],descripcion:a[2],costoAproximado:a[3],costoReal:a[4],prioridad:a[5],estado:a[6],fechaCreacion:a[7]}));

let datos = [], vista = [], pagina = 1, orden = {k:'fechaCreacion', dir:-1};
const $ = id => document.getElementById(id);
const money = v => v == null ? '—' : '$' + v.toLocaleString('en-US',{minimumFractionDigits:2});
const fmtFecha = s => s ? new Date(s).toLocaleDateString('es-EC',{day:'2-digit',month:'short',year:'numeric'}).replace(/\./g,'') : '—';
const cap = s => s.charAt(0) + s.slice(1).toLowerCase();
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

async function cargar(){
  try{
    const r = await fetch(API);
    const j = await r.json();
    if(!r.ok || !j.ok) throw new Error(j.error || r.status);
    datos = j.data;
    $('origen').textContent = 'Datos en vivo';
  }catch(e){
    console.warn('Usando datos de ejemplo:', e.message);
    datos = EJEMPLO;
    $('origen').textContent = 'Datos de ejemplo';
  }
  const areas = [...new Set(datos.map(d => d.area))].sort();
  $('f-area').innerHTML = '<option value="">Todas las áreas</option>' + areas.map(a => `<option>${esc(a)}</option>`).join('');
  $('k-total').textContent = datos.length;
  $('k-pend').textContent = datos.filter(d => d.estado === 'PENDIENTE').length;
  $('k-proc').textContent = datos.filter(d => d.estado === 'EN PROCESO').length;
  $('k-comp').textContent = datos.filter(d => d.estado === 'COMPLETADO').length;
  filtrar();
}

function filtrar(){
  const q = $('f-q').value.trim().toLowerCase(), area = $('f-area').value,
        est = $('f-estado').value, pri = $('f-prio').value, fec = $('f-fecha').value;
  vista = datos.filter(d =>
    (!q || String(d.id).includes(q.replace('#','')) || d.descripcion.toLowerCase().includes(q)) &&
    (!area || d.area === area) && (!est || d.estado === est) && (!pri || d.prioridad === pri) &&
    (!fec || (d.fechaCreacion || '').slice(0,10) === fec));
  vista.sort((a,b) => {
    const x = a[orden.k] ?? -Infinity, y = b[orden.k] ?? -Infinity;
    return (x > y ? 1 : x < y ? -1 : 0) * orden.dir;
  });
  pagina = 1;
  pintar();
}

function pintar(){
  const total = vista.length, paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const ini = (pagina - 1) * POR_PAGINA, filas = vista.slice(ini, ini + POR_PAGINA);
  $('count').textContent = total + ' registros';
  $('tbody').innerHTML = filas.length ? filas.map(d => `
    <tr>
      <td class="id">#${String(d.id).padStart(3,'0')}</td>
      <td><b>${esc(d.area)}</b></td>
      <td class="desc">${esc(d.descripcion)}</td>
      <td>${money(d.costoAproximado)}</td><td>${money(d.costoReal)}</td>
      <td><span class="pill p-${d.prioridad}">${cap(d.prioridad)}</span></td>
      <td><span class="pill e-${d.estado.replace(' ','-')}">${cap(d.estado)}</span></td>
      <td>${fmtFecha(d.fechaCreacion)}</td>
      <td><button class="eye" data-id="${d.id}" aria-label="Ver detalle">👁</button></td>
    </tr>`).join('') : '<tr><td colspan="9" class="empty">No hay registros con esos filtros. Cambia los criterios o limpia los filtros.</td></tr>';
  $('rango').textContent = total ? `Mostrando ${ini + 1}–${ini + filas.length} de ${total} registros` : 'Sin registros';
  let p = `<button ${pagina === 1 ? 'disabled' : ''} data-p="${pagina - 1}" aria-label="Anterior">‹</button>`;
  for(let i = 1; i <= paginas; i++) p += `<button class="${i === pagina ? 'on' : ''}" data-p="${i}">${i}</button>`;
  p += `<button ${pagina === paginas ? 'disabled' : ''} data-p="${pagina + 1}" aria-label="Siguiente">›</button>`;
  $('pager').innerHTML = p;
}

['f-q','f-area','f-estado','f-prio','f-fecha'].forEach(id => $(id).addEventListener('input', filtrar));
$('limpiar').onclick = () => { ['f-q','f-area','f-estado','f-prio','f-fecha'].forEach(id => $(id).value = ''); filtrar(); };
$('pager').onclick = e => { const b = e.target.closest('button'); if(b && !b.disabled){ pagina = +b.dataset.p; pintar(); } };
document.querySelector('thead').onclick = e => {
  const th = e.target.closest('th.s'); if(!th) return;
  orden = {k: th.dataset.k, dir: orden.k === th.dataset.k ? -orden.dir : 1};
  filtrar();
};
$('tbody').onclick = e => {
  const b = e.target.closest('.eye'); if(!b) return;
  const d = datos.find(x => x.id == b.dataset.id);
  $('dl').innerHTML = [['ID','#'+d.id],['Área',d.area],['Descripción',d.descripcion],['Costo aprox.',money(d.costoAproximado)],
    ['Costo real',money(d.costoReal)],['Prioridad',cap(d.prioridad)],['Estado',cap(d.estado)],['Creación',fmtFecha(d.fechaCreacion)]]
    .map(([k,v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('');
  $('dlg').showModal();
};
$('cerrar').onclick = () => $('dlg').close();
$('csv').onclick = () => {
  const cab = ['ID','Área','Descripción','Costo aproximado','Costo real','Prioridad','Estado','Fecha de creación'];
  const f = vista.map(d => [d.id,d.area,d.descripcion,d.costoAproximado ?? '',d.costoReal ?? '',d.prioridad,d.estado,(d.fechaCreacion||'').slice(0,10)]);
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
    area: $('n-area').value.trim(),
    descripcion: $('n-desc').value.trim(),
    costoAproximado: num('n-aprox'),
    costoReal: num('n-real'),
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


