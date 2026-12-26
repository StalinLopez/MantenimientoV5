// =====================================================
// CONSULTA DE DATOS SAP
// =====================================================
// Usa las APIs que ya existen en el backend.

import { enTandas, pedirConCache, traerTabla } from '../../comun/api.js';
import { agrupar, hoyLocal, sumarDias, ultimoDiaDe } from '../../comun/formato.js';
import { ACTIVIDADES_AUTONOMAS, evaluarEvidencia, frecuenciaObservada, resumirMateriales, resumirNotificaciones } from './calculos.js';

// Dias alrededor del mes en que se buscan sus notificaciones
export const DIAS_ANTES = 31;
export const DIAS_DESPUES = 62;
export const MAXIMO_SUELTAS = 60;


// Actividades de IW49N: de una orden, o el resumen de todas.
// Si falla no se detiene la pagina: queda null y cada caracteristica lo avisa
export async function traerActividades(orden) {
  try {
    return await pedirConCache(orden
      ? '/api/iw49n/consultar?' + new URLSearchParams({ orden })
      : '/api/iw49n/resumen');
  } catch (error) {
    console.error(error);
    return null;
  }
}

export const SIN_ACTIVIDADES = { actividades: 0, horas: 0, sinConvertir: 0, conTexto: 0 };

export const traerOrdenes = async () => (await pedirConCache('/api/ordenes/consultar?preventivo=1')).data;


// ---------- Fechas ----------

// Meses con ordenes, del actual hacia atras
export function mesesDisponibles(ordenes) {
  const actual = hoyLocal().slice(0, 7);
  return [...new Set(ordenes.map(o => o.fechaPlanilla.slice(0, 7)))]
    .filter(m => m && m <= actual).sort().reverse().slice(0, 13);
}


// ---------- Union de las tablas ----------

export const claveActividad = o => `${o.planMantPrev}|${o.equipo}|${o.descripcion}`;

// Posicion IP18 de la orden: mismo plan y equipo; si hay varias, la del mismo texto
export function buscarPosicion(orden, posicionesPorPlan) {
  const delPlan = posicionesPorPlan.get(orden.planMantPrev) || [];
  const delEquipo = delPlan.filter(p => (p.equipo || '') === orden.equipo);
  const candidatas = delEquipo.length ? delEquipo : delPlan;
  return candidatas.find(p => p.texto_posicion_mantenimiento === orden.descripcion) || candidatas[0] || null;
}

// Hay movimientos hasta el inicio y desde el fin del trabajo: MB51 cubre esas fechas
export function coberturaMB51(movimientos) {
  let primera = '', ultima = '';
  for (const m of movimientos) {
    const fecha = (m.fecha_contabilizacion || '').slice(0, 10);
    if (!fecha) continue;
    if (!primera || fecha < primera) primera = fecha;
    if (fecha > ultima) ultima = fecha;
  }
  return (inicio, fin) => primera !== '' && primera <= inicio.slice(0, 10) && ultima >= fin.slice(0, 10);
}

export function armarFila(orden, contexto) {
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

// Todas las ordenes preventivas planificadas en esos meses, con su evidencia
export async function cargarMeses(meses, parametros) {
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

  const delMes = ordenes.filter(o => meses.includes(o.fechaPlanilla.slice(0, 7)));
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

  return { filas: delMes.map(o => armarFila(o, contexto)), actualizado: iw47.actualizado };
}

// Una sola orden, con todas sus notificaciones y materiales
export async function cargarOrden(numero, parametros) {
  const ordenes = await traerOrdenes();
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
