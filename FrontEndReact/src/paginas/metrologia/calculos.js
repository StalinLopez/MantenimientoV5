// =====================================================
// CALCULOS DEL MODULO METROLOGIA
// =====================================================
// Funciones puras: no consultan la API ni tocan la pagina.
// Usa las reglas de puntaje de WCM Preventivo.

import { diasEntre, fechaCorta, plural } from '../../comun/formato.js';
import { MINIMO_CUMPLIMIENTO, PUNTAJE_MAXIMO } from '../wcm/calculos.js';

export const SERVICIOS = { AIRE: 'Aire', VAPOR: 'Vapor', FRIO: 'Frío', ELECTRICIDAD: 'Electricidad', AGUA: 'Agua', OTRO: 'Otro' };
export const SERVICIOS_CHECKLIST = ['AIRE', 'VAPOR', 'FRIO', 'ELECTRICIDAD', 'AGUA'];
export const TIPOS_CALIBRACION = { INTERNA: 'Interna', EXTERNA: 'Externa' };
export const ROLES = { CALIDAD: 'Calidad', METROLOGO: 'Metrólogo' };

// Estado de tiempo de la API de ordenes -> estado de la calibracion
export const ESTADOS = {
  'DENTRO DE TIEMPO': { id: 'fecha',     clase: 'ok',    texto: 'En fecha' },
  'FUERA DE TIEMPO':  { id: 'tarde',     clase: 'bajo',  texto: 'Tarde' },
  'VENCIDA':          { id: 'vencida',   clase: 'bajo',  texto: 'Vencida' },
  'POR NOTIFICAR':    { id: 'pendiente', clase: 'medio', texto: 'Por ejecutar' },
  'REVISAR':          { id: 'sinFecha',  clase: 'medio', texto: 'Sin fecha de cierre' }
};

export const estadoDe = o => ESTADOS[o.estadoTiempo];
export const estaEjecutada = o => ['fecha', 'tarde', 'sinFecha'].includes(estadoDe(o).id);

// Resultado de un grupo de ordenes contra el criterio del checklist.
// Las que aun estan en plazo no cuentan: el resultado es parcial.
// Una ejecutada sin fecha de cierre cuenta como no cumplida: no se puede probar.
export function evaluarMetrologia(ordenes) {
  const contar = id => ordenes.filter(o => estadoDe(o).id === id).length;
  const enFecha = contar('fecha');
  const pendientes = contar('pendiente');
  const exigibles = ordenes.length - pendientes;
  const cumplimiento = exigibles ? enFecha / exigibles : null;

  const ejecutadas = ordenes.filter(estaEjecutada);
  const conPlan = ordenes.filter(o => o.plan).length;
  const conCertificado = ejecutadas.filter(o => o.certificados.length).length;
  const validadas = ejecutadas.filter(o => o.validadoPor).length;

  const evidencias = {
    plan: conPlan > 0,
    certificados: ejecutadas.length > 0 && conCertificado === ejecutadas.length,
    validacion: ejecutadas.length > 0 && validadas === ejecutadas.length
  };
  const completas = Object.values(evidencias).every(Boolean);

  let puntaje = null;
  if (cumplimiento != null) {
    puntaje = !completas || cumplimiento < MINIMO_CUMPLIMIENTO ? 0 : cumplimiento === 1 ? PUNTAJE_MAXIMO : 1;
  }

  return {
    total: ordenes.length, enFecha, exigibles, pendientes, cumplimiento, evidencias, puntaje,
    tarde: contar('tarde'), vencidas: contar('vencida'), sinFecha: contar('sinFecha'),
    ejecutadas: ejecutadas.length, conPlan, conCertificado, validadas
  };
}

// Etapa de una calibracion externa sin terminar, segun las fechas del proveedor
export function etapaExterna(orden, hoy) {
  if (orden.retornado) return { clase: 'info', texto: `Retornó el ${fechaCorta(orden.retornado)}` };
  if (orden.enviado) return { clase: 'medio', texto: `En el proveedor desde el ${fechaCorta(orden.enviado)}` };
  const dias = diasEntre(hoy, orden.fechaPlan);
  return dias < 0
    ? { clase: 'bajo', texto: `Sin enviar, pasaron ${plural(-dias, 'día', 'días')}` }
    : { clase: 'medio', texto: dias ? `Por enviar, ${dias === 1 ? 'falta' : 'faltan'} ${plural(dias, 'día', 'días')}` : 'Por enviar, es hoy' };
}

// Externas sin ejecutar: las atrasadas y las que vienen en los proximos dias
export const DIAS_AVISO_EXTERNAS = 45;

export const externasPorCoordinar = (ordenes, hoy) => ordenes.filter(o =>
  o.calibracion === 'EXTERNA' && !estaEjecutada(o) && o.fechaPlan && diasEntre(hoy, o.fechaPlan) <= DIAS_AVISO_EXTERNAS);
