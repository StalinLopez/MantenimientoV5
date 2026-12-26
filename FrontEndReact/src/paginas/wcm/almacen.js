// =====================================================
// REVISIONES, EVIDENCIAS Y PARÁMETROS (Neon, /api/wcm/...)
// =====================================================

import { borrar, enTandas, enviar, pedir, subirArchivo } from '../../comun/api.js';
import { agrupar } from '../../comun/formato.js';
import { PARAMETROS_DEFECTO } from './calculos.js';

// Sin las tablas, los datos de SAP se ven igual: solo no se puede guardar
async function siHayTablas(consulta, siNo) {
  try {
    return (await consulta()).data;
  } catch (error) {
    if (error.codigo !== 'SIN_TABLAS') throw error;
    return siNo;
  }
}

const SIN_TABLAS = Symbol('sin tablas');

export async function leerParametros() {
  const guardados = await siHayTablas(() => pedir('/api/wcm/parametros'), SIN_TABLAS);
  const sinTablas = guardados === SIN_TABLAS;
  return { sinTablas, parametros: { ...PARAMETROS_DEFECTO, ...(sinTablas ? null : guardados) } };
}

export const guardarParametros = valor => enviar('/api/wcm/parametros', 'PUT', valor);

export const leerRevisiones = async meses =>
  (await enTandas(meses, mes => siHayTablas(() => pedir(`/api/wcm/revisiones?mes=${mes}`), []))).flat();

export const leerRevision = async orden =>
  (await siHayTablas(() => pedir(`/api/wcm/revisiones?orden=${orden}`), []))[0] || null;

export const guardarRevision = (orden, datos) => enviar(`/api/wcm/revisiones/${orden}`, 'PUT', datos);
export const quitarDeMuestra = orden => borrar(`/api/wcm/revisiones/${orden}`);

// Cada orden entra en la muestra del mes en que estaba planificada. Si ya estaba, no cambia
export async function agregarAMuestra(ordenes) {
  for (const [mes, delMes] of agrupar(ordenes, o => o.fechaPlanilla.slice(0, 7))) {
    await enviar('/api/wcm/revisiones', 'POST', { ordenes: delMes.map(o => o.orden), mes });
  }
}

export const rutaEvidencia = id => `/api/wcm/evidencias/${id}`;
export const subirEvidencia = (orden, tipo, archivo) => subirArchivo(`/api/wcm/revisiones/${orden}/evidencias`, archivo, { tipo });
export const quitarEvidencia = id => borrar(rutaEvidencia(id));
