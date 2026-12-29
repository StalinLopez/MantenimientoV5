// =====================================================
// CONSULTA DE DATOS SAP
// =====================================================
// Usa las APIs que ya existen en el backend.

const API_BASE = 'https://mantenimiento-v5-five.vercel.app';

const LIMITE_PAGINA = 2000;      // maximo que acepta el backend
const CONSULTAS_A_LA_VEZ = 6;
const MINUTOS_CACHE = 10;
const NOMBRE_CACHE = 'wcm-sap-4';   // cambiar si cambia lo que devuelven las APIs

// Dias alrededor del mes en que se buscan sus notificaciones
const DIAS_ANTES = 31;
const DIAS_DESPUES = 62;
const MAXIMO_SUELTAS = 60;


// ---------- Consultas ----------

async function pedir(ruta, opciones) {
  let respuesta;
  try {
    respuesta = await fetch(API_BASE + ruta, { cache: 'no-store', ...opciones });
  } catch {
    throw new Error('No hay conexión con la API. Revise su red e intente otra vez.');
  }
  const json = await respuesta.json().catch(() => null);
  if (!respuesta.ok || !json?.ok) {
    const error = new Error(json?.error || `La API respondió con el error ${respuesta.status}.`);
    error.estado = respuesta.status;
    error.codigo = json?.codigo;
    throw error;
  }
  return json;
}

// Guarda la respuesta unos minutos para no repetirla al cambiar de pagina
async function pedirConCache(ruta) {
  const cache = 'caches' in window ? await caches.open(NOMBRE_CACHE).catch(() => null) : null;
  const guardada = await cache?.match(API_BASE + ruta);
  if (guardada && Date.now() - guardada.headers.get('x-guardado') < MINUTOS_CACHE * 60000) return guardada.json();

  const json = await pedir(ruta);
  // Si el navegador no tiene espacio, se sigue sin cache
  await cache?.put(API_BASE + ruta, new Response(JSON.stringify(json), { headers: { 'x-guardado': Date.now() } })).catch(() => {});
  return json;
}

const borrarCache = async () => { if ('caches' in window) await caches.delete(NOMBRE_CACHE); };

// Ejecuta la funcion sobre la lista, pocas a la vez para no saturar la API
async function enTandas(lista, funcion) {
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

// Trae todas las paginas de una transaccion
async function traerTabla(transaccion, filtros = {}) {
  const ruta = pagina => `/api/${transaccion}/consultar?` + new URLSearchParams({ ...filtros, limite: LIMITE_PAGINA, pagina });
  const primera = await pedirConCache(ruta(1));
  const resto = await enTandas(
    Array.from({ length: Math.max(0, primera.totalPaginas - 1) }, (_, i) => i + 2),
    async pagina => (await pedirConCache(ruta(pagina))).data
  );
  return { data: primera.data.concat(...resto), actualizado: primera.lastUpdate };
}

// Actividades de IW49N: de una orden, o el resumen de todas.
// Si falla no se detiene la pagina: queda null y cada caracteristica lo avisa
async function traerActividades(orden) {
  try {
    return await pedirConCache(orden
      ? '/api/iw49n/consultar?' + new URLSearchParams({ orden })
      : '/api/iw49n/resumen');
  } catch (error) {
    console.error(error);
    return null;
  }
}

const SIN_ACTIVIDADES = { actividades: 0, horas: 0, dias: 0, sinConvertir: 0, conTexto: 0 };

const traerOrdenes = async () => (await pedirConCache('/api/ordenes/consultar?preventivo=1')).data;


// ---------- Fechas ----------

// Fecha de hoy en Ecuador (AAAA-MM-DD)
const hoyLocal = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Guayaquil' });

const sumarDias = (fecha, dias) => new Date(Date.parse(fecha) + dias * 86400000).toISOString().slice(0, 10);

// Meses con ordenes, del actual hacia atras
function mesesDisponibles(ordenes) {
  const actual = hoyLocal().slice(0, 7);
  return [...new Set(ordenes.map(o => o.fechaPlanilla.slice(0, 7)))]
    .filter(m => m && m <= actual).sort().reverse().slice(0, 13);
}


// ---------- Union de las tablas ----------

function agrupar(lista, clave) {
  const mapa = new Map();
  for (const x of lista) {
    const k = clave(x);
    if (mapa.has(k)) mapa.get(k).push(x); else mapa.set(k, [x]);
  }
  return mapa;
}

const claveActividad = o => `${o.planMantPrev}|${o.equipo}|${o.descripcion}`;

// Posicion IP18 de la orden: mismo plan y equipo; si hay varias, la del mismo texto
function buscarPosicion(orden, posicionesPorPlan) {
  const delPlan = posicionesPorPlan.get(orden.planMantPrev) || [];
  const delEquipo = delPlan.filter(p => (p.equipo || '') === orden.equipo);
  const candidatas = delEquipo.length ? delEquipo : delPlan;
  return candidatas.find(p => p.texto_posicion_mantenimiento === orden.descripcion) || candidatas[0] || null;
}

// Hay movimientos hasta el inicio y desde el fin del trabajo: MB51 cubre esas fechas
function coberturaMB51(movimientos) {
  let primera = '', ultima = '';
  for (const m of movimientos) {
    const fecha = (m.fecha_contabilizacion || '').slice(0, 10);
    if (!fecha) continue;
    if (!primera || fecha < primera) primera = fecha;
    if (fecha > ultima) ultima = fecha;
  }
  return (inicio, fin) => primera !== '' && primera <= inicio.slice(0, 10) && ultima >= fin.slice(0, 10);
}

function armarFila(orden, contexto) {
  const { parametros } = contexto;
  const posicion = buscarPosicion(orden, contexto.posiciones);
  const notif = resumirNotificaciones(contexto.notificaciones.get(orden.orden) || []);
  const materiales = resumirMateriales(contexto.movimientos.get(orden.orden) || [], contexto.precios, parametros);
  const frecuencia = frecuenciaObservada(
    contexto.fechas.get(claveActividad(orden)).map(o => o.fechaPlanilla).filter(Boolean));

  return {
    orden, posicion, notif, materiales,
    linea: posicion?.descripcion || 'Sin línea',
    autonoma: ACTIVIDADES_AUTONOMAS.includes(posicion?.clase_actividad_pm),
    ...evaluarEvidencia({ orden, posicion, notif, materiales, frecuencia, hoy: hoyLocal(), cubreMB51: contexto.cubreMB51,
      horasPlan: contexto.horasPlan && (contexto.horasPlan[orden.orden] || SIN_ACTIVIDADES)
    }, parametros)
  };
}

const ultimoDiaDe = mes => {
  const [ano, numero] = mes.split('-').map(Number);
  return new Date(Date.UTC(ano, numero, 0)).toISOString().slice(0, 10);
};

// Todas las ordenes preventivas planificadas en esos meses, con su evidencia.
// Las de metrologia van aparte, sin evidencia. En su modulo solo se miden las del
// Excel, con la fecha del Excel: enMetrologia son esas
async function cargarMeses(meses, parametros) {
  // Con varios meses se traen todas las notificaciones, sin pedir ordenes sueltas
  const fechasIW47 = meses.length > 1 ? {}
    : { desde: sumarDias(`${meses[0]}-01`, -DIAS_ANTES), hasta: sumarDias(ultimoDiaDe(meses[0]), DIAS_DESPUES) };

  const [ordenes, ip18, iw47, mb51, mm60, actividades] = await Promise.all([
    traerOrdenes(),
    traerTabla('ip18'),
    traerTabla('iw47', fechasIW47),
    traerTabla('mb51'),
    traerTabla('mm60'),
    traerActividades()
  ]);

  const planificadas = ordenes.filter(o => meses.includes(o.fechaPlanilla.slice(0, 7)));
  const delMes = planificadas.filter(o => !o.metrologia);
  const notificaciones = agrupar(iw47.data, n => n.orden);

  // Notificadas mucho antes o despues del mes: se piden una por una
  const sueltas = meses.length > 1 ? [] : delMes.filter(o => o.existeIW47 && !notificaciones.has(o.orden)).slice(0, MAXIMO_SUELTAS);
  await enTandas(sueltas, async o =>
    notificaciones.set(o.orden, (await traerTabla('iw47', { orden: o.orden })).data));

  const contexto = {
    parametros,
    horasPlan: actividades && actividades.data,
    notificaciones,
    posiciones: agrupar(ip18.data, p => p.plan_mantenimiento_preventivo),
    movimientos: agrupar(mb51.data, m => m.orden),
    cubreMB51: coberturaMB51(mb51.data),
    precios: new Map(mm60.data.map(m => [m.material, m])),
    fechas: agrupar(ordenes, claveActividad)
  };

  return { filas: delMes.map(o => armarFila(o, contexto)), metrologia: planificadas.filter(o => o.metrologia),
    enMetrologia: ordenes.filter(o => meses.includes((o.fechaMetrologia || '').slice(0, 7))), actualizado: iw47.actualizado };
}

// Una sola orden, con todas sus notificaciones y materiales
async function cargarOrden(numero, parametros, traer = traerOrdenes) {
  const ordenes = await traer();
  const orden = ordenes.find(o => o.orden === numero);
  if (!orden) return null;

  const [ip18, iw47, mb51, actividades] = await Promise.all([
    traerTabla('ip18', { plan_mantenimiento_preventivo: orden.planMantPrev }),
    traerTabla('iw47', { orden: numero }),
    traerTabla('mb51', { orden: numero }),
    traerActividades(numero)
  ]);

  const codigos = [...new Set(mb51.data.map(m => m.material))];
  const precios = (await enTandas(codigos, async material => (await traerTabla('mm60', { material })).data)).flat();

  // Sin salidas: se piden el primer y el ultimo movimiento alrededor del trabajo
  let extremos = [];
  if (!mb51.data.length) {
    const { inicio, fin } = resumirNotificaciones(iw47.data);
    const hasta = (inicio || fin || orden.fechaFin).slice(0, 10);
    const desde = (fin || orden.fechaFin).slice(0, 10);
    if (hasta && desde) extremos = (await Promise.all([{ hasta }, { desde }].map(async filtro =>
      (await pedirConCache('/api/mb51/consultar?' + new URLSearchParams({ ...filtro, limite: 1 }))).data))).flat();
  }

  const fila = armarFila(orden, {
    parametros,
    horasPlan: actividades && { [numero]: actividades.resumen },
    notificaciones: new Map([[numero, iw47.data]]),
    posiciones: agrupar(ip18.data, p => p.plan_mantenimiento_preventivo),
    movimientos: new Map([[numero, mb51.data]]),
    cubreMB51: coberturaMB51(extremos),
    precios: new Map(precios.map(m => [m.material, m])),
    fechas: agrupar(ordenes, claveActividad)
  });

  fila.actividades = actividades && actividades.data;

  const p = fila.posicion;
  if (p?.grupo_hojas_ruta) {
    const hoja = await traerTabla('ia09', {
      tipo_hoja_ruta: p.tipo_hoja_ruta,
      grupo_hojas_ruta: p.grupo_hojas_ruta,
      contador_grupo_hoja_ruta: p.contador_grupo_hoja_ruta
    });
    fila.hojaRuta = hoja.data[0]?.descripcion || '';
  }

  return { fila, actualizado: iw47.actualizado };
}
