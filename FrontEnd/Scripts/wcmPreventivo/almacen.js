// =====================================================
// GUARDADO DE REVISIONES, EVIDENCIAS Y PARAMETROS
// =====================================================
// Modo servidor: se guarda en Neon con /api/wcm/...
// Modo local: mientras el backend nuevo no este publicado o falten
// sus tablas, se guarda en este navegador (IndexedDB).

const Almacen = (() => {
  let enNavegador = false;
  let parametros = null;
  let conexion = null;

  // ---------- Navegador (IndexedDB) ----------

  const promesa = solicitud => new Promise((resolver, rechazar) => {
    solicitud.onsuccess = () => resolver(solicitud.result);
    solicitud.onerror = () => rechazar(solicitud.error);
  });

  function base() {
    if (!conexion) {
      const solicitud = indexedDB.open('wcm-preventivo', 1);
      solicitud.onupgradeneeded = () => {
        const bd = solicitud.result;
        bd.createObjectStore('revisiones', { keyPath: 'orden' });
        bd.createObjectStore('evidencias', { keyPath: 'id', autoIncrement: true }).createIndex('orden', 'orden');
        bd.createObjectStore('parametros');
      };
      conexion = promesa(solicitud);
    }
    return conexion;
  }

  const leer = async nombre => (await base()).transaction(nombre).objectStore(nombre);
  const escribir = async nombre => (await base()).transaction(nombre, 'readwrite').objectStore(nombre);

  async function conEvidencias(revision) {
    const archivos = await promesa((await leer('evidencias')).index('orden').getAll(revision.orden));
    return { ...revision, evidencias: archivos.map(({ contenido, ...datos }) => datos) };
  }

  const local = {
    revisiones: async mes => {
      const todas = await promesa((await leer('revisiones')).getAll());
      return Promise.all(todas.filter(r => !mes || r.mes === mes).map(conEvidencias));
    },

    revision: async orden => {
      const revision = await promesa((await leer('revisiones')).get(orden));
      return revision ? conEvidencias(revision) : null;
    },

    agregar: async (ordenes, mes) => {
      const tabla = await escribir('revisiones');
      const existentes = new Set(await promesa(tabla.getAllKeys()));
      await Promise.all(ordenes.filter(o => !existentes.has(o)).map(orden => promesa(tabla.add({
        orden, mes, marcas: {}, observaciones: {}, accionMejora: '', revisor: '', actualizado: new Date().toISOString()
      }))));
    },

    guardar: async (orden, datos) =>
      promesa((await escribir('revisiones')).put({ orden, ...datos, actualizado: new Date().toISOString() })),

    quitar: async orden => {
      const tabla = await escribir('evidencias');
      const claves = await promesa(tabla.index('orden').getAllKeys(orden));
      await Promise.all(claves.map(id => promesa(tabla.delete(id))));
      await promesa((await escribir('revisiones')).delete(orden));
    },

    subir: async (orden, tipo, archivo) => promesa((await escribir('evidencias')).add({
      orden, tipo, nombre: archivo.name, mime: archivo.type, creado: new Date().toISOString(), contenido: archivo
    })),

    quitarEvidencia: async id => promesa((await escribir('evidencias')).delete(id)),

    url: async id => URL.createObjectURL((await promesa((await leer('evidencias')).get(id))).contenido),

    guardarParametros: async valor => promesa((await escribir('parametros')).put(valor, 1))
  };

  // ---------- Servidor (Neon) ----------

  const enviar = (metodo, datos) =>
    ({ method: metodo, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos) });

  const servidor = {
    revisiones: async mes => (await pedir(`/api/wcm/revisiones?mes=${mes}`)).data,
    revision: async orden => (await pedir(`/api/wcm/revisiones?orden=${orden}`)).data[0] || null,
    agregar: (ordenes, mes) => pedir('/api/wcm/revisiones', enviar('POST', { ordenes, mes })),
    guardar: (orden, datos) => pedir(`/api/wcm/revisiones/${orden}`, enviar('PUT', datos)),
    quitar: orden => pedir(`/api/wcm/revisiones/${orden}`, { method: 'DELETE' }),
    subir: (orden, tipo, archivo) => {
      const cuerpo = new FormData();
      cuerpo.append('tipo', tipo);
      cuerpo.append('archivo', archivo, archivo.name);
      return pedir(`/api/wcm/revisiones/${orden}/evidencias`, { method: 'POST', body: cuerpo });
    },
    quitarEvidencia: id => pedir(`/api/wcm/evidencias/${id}`, { method: 'DELETE' }),
    url: async id => `${API_BASE}/api/wcm/evidencias/${id}`,
    guardarParametros: valor => pedir('/api/wcm/parametros', enviar('PUT', valor))
  };

  const actual = () => enNavegador ? local : servidor;

  // ---------- Inicio ----------

  // Solo se usa el navegador si el servidor dice que aun no tiene el modulo.
  // Ante cualquier otro error se avisa, para no separar los datos sin querer.
  async function iniciar() {
    let guardados;
    try {
      guardados = (await pedir('/api/wcm/parametros')).data;
    } catch (error) {
      if (error.estado !== 404 && error.codigo !== 'SIN_TABLAS') throw error;
      enNavegador = true;
      guardados = await promesa((await leer('parametros')).get(1));
    }
    parametros = { ...PARAMETROS_DEFECTO, ...guardados };
  }

  // Pasa a Neon lo guardado en este navegador, sin pisar revisiones ya marcadas.
  // Las marcas van al final: si algo falla, se puede repetir y continua.
  async function pasarAlServidor() {
    // Los parametros solo si nadie los guardo aun en Neon
    const propios = await promesa((await leer('parametros')).get(1));
    if (propios && !(await pedir('/api/wcm/parametros')).data) {
      await servidor.guardarParametros({ ...PARAMETROS_DEFECTO, ...propios });
    }

    let omitidas = 0;
    for (const { orden, evidencias, actualizado, ...datos } of await local.revisiones()) {
      await servidor.agregar([orden], datos.mes);
      const enServidor = await servidor.revision(orden);
      if (Object.keys(enServidor.marcas).length) { omitidas++; continue; }

      for (const e of evidencias) {
        const { contenido } = await promesa((await leer('evidencias')).get(e.id));
        await servidor.subir(orden, e.tipo, new File([contenido], e.nombre, { type: e.mime }));
        await local.quitarEvidencia(e.id);
      }
      await servidor.guardar(orden, datos);
      await local.quitar(orden);
    }
    return omitidas;
  }

  return {
    iniciar,
    pasarAlServidor,
    esLocal: () => enNavegador,
    cantidadPorPasar: async () => enNavegador ? 0 : promesa((await leer('revisiones')).count()),
    parametros: () => parametros,
    revisionesDe: async meses => (await enTandas(meses, mes => actual().revisiones(mes))).flat(),
    revision: orden => actual().revision(orden),
    agregar: (ordenes, mes) => actual().agregar(ordenes, mes),
    guardar: (orden, datos) => actual().guardar(orden, datos),
    quitar: orden => actual().quitar(orden),
    subir: (orden, tipo, archivo) => actual().subir(orden, tipo, archivo),
    quitarEvidencia: id => actual().quitarEvidencia(id),
    url: id => actual().url(id),
    guardarParametros: valor => actual().guardarParametros(valor)
  };
})();
