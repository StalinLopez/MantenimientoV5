// =====================================================
// CONSULTAS A LA API
// =====================================================
// Todas llevan el token de la sesión de Clerk.

const API_BASE = (import.meta.env.VITE_API_URL || 'https://mantenimiento-v5-five.vercel.app').replace(/\/$/, '');

const LIMITE_PAGINA = 2000;      // máximo que acepta el backend
const CONSULTAS_A_LA_VEZ = 6;
const MINUTOS_CACHE = 10;
const NOMBRE_CACHE = 'portal-sap-1';   // cambiar si cambia lo que devuelven las API

let obtenerToken = async () => null;
export const usarToken = funcion => { obtenerToken = funcion; };

async function consultar(ruta, opciones = {}) {
  const token = await obtenerToken();
  try {
    return await fetch(API_BASE + ruta, {
      cache: 'no-store', ...opciones,
      headers: { ...opciones.headers, ...(token && { Authorization: `Bearer ${token}` }) }
    });
  } catch {
    throw new Error('No hay conexión con la API. Revise su red e intente otra vez.');
  }
}

async function comprobar(respuesta, json) {
  if (respuesta.ok && json?.ok !== false) return;
  const error = new Error(json?.mensaje || json?.error || `La API respondió con el error ${respuesta.status}.`);
  error.estado = respuesta.status;
  error.codigo = json?.codigo;
  throw error;
}

export async function pedir(ruta, opciones) {
  const respuesta = await consultar(ruta, opciones);
  const json = await respuesta.json().catch(() => null);
  await comprobar(respuesta, json);
  if (!json) throw new Error('La API devolvió una respuesta que no se puede leer.');
  return json;
}

export const enviar = (ruta, metodo, datos) => pedir(ruta, {
  method: metodo, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos)
});

export const borrar = ruta => pedir(ruta, { method: 'DELETE' });

export function subirArchivo(ruta, archivo, campos = {}) {
  const cuerpo = new FormData();
  for (const [nombre, valor] of Object.entries(campos)) cuerpo.append(nombre, valor);
  cuerpo.append('archivo', archivo, archivo.name);
  return pedir(ruta, { method: 'POST', body: cuerpo });
}

// Fotos y PDF: un <img> o un enlace no pueden enviar el token, así que se
// descargan aquí. Quien lo pide libera la dirección con URL.revokeObjectURL.
export async function descargarArchivo(ruta) {
  const respuesta = await consultar(ruta);
  if (!respuesta.ok) await comprobar(respuesta, await respuesta.json().catch(() => null));
  return URL.createObjectURL(await respuesta.blob());
}

// ---------- Memoria del navegador ----------

const abrirCache = async () => 'caches' in window ? caches.open(NOMBRE_CACHE).catch(() => null) : null;

// Guarda la respuesta unos minutos para no repetirla al cambiar de página
export async function pedirConCache(ruta) {
  const cache = await abrirCache();
  const guardada = await cache?.match(API_BASE + ruta);
  if (guardada && Date.now() - guardada.headers.get('x-guardado') < MINUTOS_CACHE * 60000) return guardada.json();

  const json = await pedir(ruta);
  // Si el navegador no tiene espacio, se sigue sin caché
  await cache?.put(API_BASE + ruta, new Response(JSON.stringify(json), { headers: { 'x-guardado': Date.now() } })).catch(() => {});
  return json;
}

export const borrarCache = async () => { if ('caches' in window) await caches.delete(NOMBRE_CACHE).catch(() => {}); };

// ---------- Tablas completas ----------

// Ejecuta la función sobre la lista, pocas a la vez para no saturar la API
export async function enTandas(lista, funcion) {
  const salida = new Array(lista.length);
  let siguiente = 0;
  await Promise.all(Array.from({ length: Math.min(CONSULTAS_A_LA_VEZ, lista.length) }, async () => {
    while (siguiente < lista.length) {
      const i = siguiente++;
      salida[i] = await funcion(lista[i]);
    }
  }));
  return salida;
}

// Trae todas las páginas de una transacción
export async function traerTabla(transaccion, filtros = {}) {
  const ruta = pagina => `/api/${transaccion}/consultar?` + new URLSearchParams({ ...filtros, limite: LIMITE_PAGINA, pagina });
  const primera = await pedirConCache(ruta(1));
  const resto = await enTandas(
    Array.from({ length: Math.max(0, primera.totalPaginas - 1) }, (_, i) => i + 2),
    async pagina => (await pedirConCache(ruta(pagina))).data
  );
  return { data: primera.data.concat(...resto), actualizado: primera.lastUpdate };
}
