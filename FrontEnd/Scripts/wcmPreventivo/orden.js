// =====================================================
// REVISION DE UNA ORDEN
// =====================================================

const LADO_MAXIMO_FOTO = 1600;             // pixeles
const TAMANO_MAXIMO = 4 * 1024 * 1024;     // limite del backend

let fila = null;
let revision = null;       // null = la orden aun no esta en la muestra
let sinGuardar = false;

const numeroOrden = new URLSearchParams(location.search).get('orden') || '';
const mesOrden = () => fila.orden.fechaPlanilla.slice(0, 7);


// ---------- Marcas de la persona que revisa ----------

function pintarCriterios() {
  $('listaCriterios').innerHTML = ['Planificación', 'Ejecución'].map(fase => `
    <section class="tarjeta">
      <h2>${fase}</h2>
      <ul class="lista-criterios">${CRITERIOS.filter(c => c.fase === fase).map(c => {
        const sap = fila.criterios[c.id];
        const opciones = [['cumple', 'Cumple'], ['no', 'No cumple'], ...(c.na ? [['na', 'No aplica']] : [])];
        return `<li>
          <div class="criterio-titulo"><strong>${c.nombre}</strong>${pildora(SUGERENCIAS[sap.sugerencia])}</div>
          <p class="nota">${esc(sap.texto)}</p>
          <fieldset class="segmentos"><legend class="solo-lector">${c.nombre}</legend>
            ${opciones.map(([valor, texto]) => `<label><input type="radio" name="${c.id}" value="${valor}"
              ${revision?.marcas[c.id] === valor ? 'checked' : ''}><span>${texto}</span></label>`).join('')}
          </fieldset>
          <input class="campo observacion" data-criterio="${c.id}" maxlength="500" aria-label="Observación: ${c.nombre}"
            placeholder="Observación" value="${esc(revision?.observaciones[c.id])}">
        </li>`;
      }).join('')}</ul>
    </section>`).join('');
}

function leerFormulario() {
  const marcas = {};
  const observaciones = {};
  for (const c of CRITERIOS) {
    const marca = document.querySelector(`input[name="${c.id}"]:checked`)?.value;
    const observacion = document.querySelector(`[data-criterio="${c.id}"]`).value.trim();
    if (marca) marcas[c.id] = marca;
    if (observacion) observaciones[c.id] = observacion;
  }
  return { mes: mesOrden(), marcas, observaciones, accionMejora: $('accionMejora').value.trim(), revisor: $('revisor').value.trim() };
}

function pintarAvance() {
  const { marcas } = leerFormulario();
  const r = resultadoRevision({ marcas });
  const inicial = !revision && !sinGuardar;
  $('resultadoOrden').innerHTML = pildora(inicial ? RESULTADOS.fuera : RESULTADOS[r.estado]);
  $('avance').textContent = `${r.marcadas} de ${CRITERIOS.length} características marcadas` + (sinGuardar ? ' · sin guardar' : '');
}

function cambio() {
  sinGuardar = true;
  pintarAvance();
}

// Solo llena lo que falta y donde SAP tiene respuesta: no cambia lo ya marcado
function usarSugerencias() {
  let llenas = 0;
  for (const c of CRITERIOS) {
    const sugerencia = fila.criterios[c.id].sugerencia;
    if (sugerencia === 'revisar' || document.querySelector(`input[name="${c.id}"]:checked`)) continue;
    document.querySelector(`input[name="${c.id}"][value="${sugerencia}"]`).checked = true;
    llenas++;
  }
  if (llenas) cambio();
  mostrarMensaje(llenas
    ? `Se marcaron ${plural(llenas, 'característica', 'características')} con lo que dice SAP. Revíselas antes de guardar.`
    : 'No quedan características que SAP pueda sugerir.', 'aviso');
}

async function guardar() {
  const datos = leerFormulario();
  if (!datos.revisor) {
    $('revisor').focus();
    throw new Error('Escriba quién hace la revisión.');
  }
  await Almacen.guardar(numeroOrden, datos);
  revision = { ...datos, evidencias: revision?.evidencias || [] };
  localStorage.setItem('wcm-revisor', datos.revisor);
  sinGuardar = false;
  pintarAvance();
  mostrarMensaje('Revisión guardada.');
}


// ---------- Evidencias ----------

async function pintarEvidencias() {
  const lista = revision?.evidencias || [];
  const tarjetas = await Promise.all(lista.map(async e => {
    const url = await Almacen.url(e.id);
    const vista = e.mime.startsWith('image/') ? `<img src="${url}" alt="${TIPOS_EVIDENCIA[e.tipo]}: ${esc(e.nombre)}">` : '<strong>PDF</strong>';
    return `<figure class="evidencia">
      <a href="${url}" target="_blank" rel="noopener">${vista}</a>
      <figcaption><span><strong>${TIPOS_EVIDENCIA[e.tipo]}</strong> ${esc(e.nombre)}</span>
        <button class="btn-texto" type="button" data-evidencia="${e.id}" aria-label="Eliminar ${esc(e.nombre)}">Eliminar</button></figcaption>
    </figure>`;
  }));
  $('evidencias').innerHTML = tarjetas.join('') || '<p class="nota">Aún no hay fotos ni PDA de esta orden.</p>';
}

// Reduce las fotos del celular antes de subirlas
async function prepararArchivo(archivo) {
  if (archivo.type === 'application/pdf') {
    if (archivo.size > TAMANO_MAXIMO) throw new Error('El PDF supera los 4 MB.');
    return archivo;
  }
  const imagen = await createImageBitmap(archivo).catch(() => {
    throw new Error('No se pudo abrir la imagen. Use una foto JPG o PNG, o un archivo PDF.');
  });
  const escala = Math.min(1, LADO_MAXIMO_FOTO / Math.max(imagen.width, imagen.height));
  const lienzo = document.createElement('canvas');
  lienzo.width = Math.round(imagen.width * escala);
  lienzo.height = Math.round(imagen.height * escala);
  const pincel = lienzo.getContext('2d');
  pincel.fillStyle = '#fff';   // un PNG transparente quedaria negro en JPG
  pincel.fillRect(0, 0, lienzo.width, lienzo.height);
  pincel.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
  const jpg = await new Promise(r => lienzo.toBlob(r, 'image/jpeg', 0.82));
  return new File([jpg], archivo.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
}

// Las marcas sin guardar del formulario no se tocan
async function refrescarEvidencias() {
  const guardada = await Almacen.revision(numeroOrden);
  revision = revision ? { ...revision, evidencias: guardada.evidencias } : guardada;
  await pintarEvidencias();
  pintarAvance();
}

async function subirEvidencia(archivo) {
  const listo = await prepararArchivo(archivo);
  await Almacen.agregar([numeroOrden], mesOrden());   // si ya estaba en la muestra no cambia nada
  await Almacen.subir(numeroOrden, $('tipoEvidencia').value, listo);
  await refrescarEvidencias();
  mostrarMensaje('Evidencia guardada.');
}


// ---------- Eventos ----------

$('listaCriterios').addEventListener('input', cambio);
$('accionMejora').addEventListener('input', cambio);
$('revisor').addEventListener('input', cambio);
$('btnSugerencias').addEventListener('click', usarSugerencias);
$('btnGuardar').addEventListener('click', () => conBoton($('btnGuardar'), guardar));
$('btnEvidencia').addEventListener('click', () => $('archivoEvidencia').click());

$('archivoEvidencia').addEventListener('change', async () => {
  const [archivo] = $('archivoEvidencia').files;
  if (archivo) await conBoton($('btnEvidencia'), () => subirEvidencia(archivo));
  $('archivoEvidencia').value = '';
});

$('evidencias').addEventListener('click', e => {
  const boton = e.target.closest('[data-evidencia]');
  if (!boton || !confirm('¿Eliminar esta evidencia?')) return;
  conBoton(boton, async () => {
    await Almacen.quitarEvidencia(Number(boton.dataset.evidencia));
    await refrescarEvidencias();
    mostrarMensaje('Evidencia eliminada.');
  });
});

window.addEventListener('beforeunload', e => { if (sinGuardar) e.preventDefault(); });

iniciarPagina(async () => {
  if (!/^\d{1,20}$/.test(numeroOrden)) throw new Error('Falta el número de orden. Vuelva al listado y elija una.');

  const [datos, guardada] = await Promise.all([
    cargarOrden(numeroOrden, Almacen.parametros()),
    Almacen.revision(numeroOrden)
  ]);
  if (!datos) throw new Error(`La orden ${numeroOrden} no existe en IW39 o no pertenece a un plan de mantenimiento preventivo.`);

  fila = datos.fila;
  revision = guardada;
  $('lastUpdate').textContent = fechaHora(datos.actualizado);
  $('accionMejora').value = revision?.accionMejora || '';
  $('revisor').value = revision?.revisor || localStorage.getItem('wcm-revisor') || '';

  document.title = `Orden ${numeroOrden} | WCM Preventivo`;
  pintarCabecera(fila);
  pintarMateriales(fila);
  pintarProcedimientos(fila);
  pintarNotificacion(fila);
  pintarCriterios();
  pintarAvance();
  await pintarEvidencias();
  mostrarMensaje('');
  $('cuerpoOrden').hidden = false;
});
