// =====================================================
// CALCULOS DEL MODULO METROLOGIA
// =====================================================
// Funciones puras: no consultan la API ni tocan la pagina.
// Usa las utilidades de wcmPreventivo/calculos.js

const SERVICIOS = { AIRE: 'Aire', VAPOR: 'Vapor', FRIO: 'Frío', ELECTRICIDAD: 'Electricidad', AGUA: 'Agua', OTRO: 'Otro' };
const SERVICIOS_CHECKLIST = ['AIRE', 'VAPOR', 'FRIO', 'ELECTRICIDAD', 'AGUA'];
const TIPOS_CALIBRACION = { INTERNA: 'Interna', EXTERNA: 'Externa' };
const ROLES = { CALIDAD: 'Calidad', METROLOGO: 'Metrólogo' };

// Estado de la calibracion. enPlazo = todavia no se juzga
const ESTADOS = {
  fecha:           { id: 'fecha',           clase: 'ok',    texto: 'En fecha' },
  tarde:           { id: 'tarde',           clase: 'bajo',  texto: 'Ejecutada tarde' },
  notificadaTarde: { id: 'notificadaTarde', clase: 'bajo',  texto: 'Notificada tarde' },
  sinNotificar:    { id: 'sinNotificar',    clase: 'bajo',  texto: 'Sin notificar' },
  vencida:         { id: 'vencida',         clase: 'bajo',  texto: 'Vencida' },
  sinFecha:        { id: 'sinFecha',        clase: 'medio', texto: 'Falta una fecha' },
  porNotificar:    { id: 'porNotificar',    clase: 'medio', texto: 'Por notificar', enPlazo: true },
  pendiente:       { id: 'pendiente',       clase: 'medio', texto: 'Por ejecutar', enPlazo: true }
};

// Misma regla que WCM Preventivo: ejecutar y notificar tienen, cada uno, plazo
// hasta "tolerancia" dias despues de la fecha planificada. Antes tambien cumple.
function evaluarFechas(o, tolerancia, hoy) {
  const vencida = !!o.fechaPlan && diasEntre(o.fechaPlan, hoy) > tolerancia;
  const juzgar = (fecha, tarde) => !o.fechaPlan || !fecha ? 'sinFecha'
    : diasEntre(o.fechaPlan, fecha) <= tolerancia ? 'fecha' : tarde;

  const ejecucion = o.ejecutada ? juzgar(o.fechaReal, 'tarde') : vencida ? 'vencida' : 'pendiente';
  const notificacion = o.notificada ? juzgar(o.fechaNotificada, 'notificadaTarde') : vencida ? 'sinNotificar' : 'porNotificar';
  // Si la ejecucion esta bien, decide la notificacion
  return { ejecucion: ESTADOS[ejecucion], notificacion: ESTADOS[notificacion],
    estado: ESTADOS[ejecucion === 'fecha' ? notificacion : ejecucion] };
}

// Ordenes de la API con su estado: { ...orden, ejecucion, notificacion, estado }
const conEstado = (ordenes, tolerancia, hoy) => ordenes.map(o => ({ ...o, ...evaluarFechas(o, tolerancia, hoy) }));

// Regla de stalin: la calibracion esta completada si su orden esta cerrada,
// notificada o ambas en SAP. Hacerla tarde no la deja sin completar.
const estaCompletada = o => ['ORDEN CERRADA', 'ORDEN NOTIFICADA'].includes(o.estadoOrden);

const estadoDe = o => o.estado;
const estaEjecutada = o => o.ejecutada;

// Resultado de un grupo de ordenes contra el criterio del checklist.
// Las que aun estan en plazo no cuentan: el resultado es parcial.
// Una ejecutada sin fecha de cierre cuenta como no cumplida: no se puede probar.
function evaluarMetrologia(ordenes) {
  const contar = id => ordenes.filter(o => estadoDe(o).id === id).length;
  const enFecha = contar('fecha');
  const pendientes = ordenes.filter(o => estadoDe(o).enPlazo).length;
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

  return {
    total: ordenes.length, enFecha, exigibles, pendientes, cumplimiento, evidencias,
    tarde: contar('tarde'), notificadasTarde: contar('notificadaTarde'), sinNotificar: contar('sinNotificar'), vencidas: contar('vencida'), sinFecha: contar('sinFecha'),
    ejecutadas: ejecutadas.length, conPlan, conCertificado, validadas
  };
}

// Etapa de una calibracion externa sin terminar, segun las fechas del proveedor
function etapaExterna(orden, hoy) {
  if (orden.retornado) return { clase: 'info', texto: `Retornó el ${fechaCorta(orden.retornado)}` };
  if (orden.enviado) return { clase: 'medio', texto: `En el proveedor desde el ${fechaCorta(orden.enviado)}` };
  const dias = diasEntre(hoy, orden.fechaPlan);
  return dias < 0
    ? { clase: 'bajo', texto: `Sin enviar, pasaron ${plural(-dias, 'día', 'días')}` }
    : { clase: 'medio', texto: dias ? `Por enviar, ${dias === 1 ? 'falta' : 'faltan'} ${plural(dias, 'día', 'días')}` : 'Por enviar, es hoy' };
}

// Externas sin ejecutar: las atrasadas y las que vienen en los proximos dias
const DIAS_AVISO_EXTERNAS = 45;

const externasPorCoordinar = (ordenes, hoy) => ordenes.filter(o =>
  o.calibracion === 'EXTERNA' && !estaEjecutada(o) && o.fechaPlan && diasEntre(hoy, o.fechaPlan) <= DIAS_AVISO_EXTERNAS);


// ---------- Que pasa con una orden ----------

const textoDias = d => d === 0 ? 'el mismo día' : `${plural(Math.abs(d), 'día', 'días')} ${d > 0 ? 'después' : 'antes'}`;

function explicarEjecucion(o, tolerancia, hoy) {
  if (!o.fechaPlan) return 'La orden no tiene fecha planificada en IW39.';
  const limite = sumarDias(o.fechaPlan, tolerancia);
  const plan = `Debía realizarse el ${fechaCorta(o.fechaPlan)} (${o.fechaDelExcel ? 'Fecha de Calibración del Excel' : 'fecha planificada de SAP'}), con plazo hasta el ${fechaCorta(limite)}.`;
  switch (o.ejecucion.id) {
    case 'pendiente': return `${plan} Aún no se ejecuta y sigue en plazo.`;
    case 'vencida': return `${plan} El plazo venció hace ${plural(diasEntre(limite, hoy), 'día', 'días')} y SAP no la muestra ejecutada.`;
    case 'sinFecha': return `${plan} SAP la da por ejecutada, pero sin fecha: no se puede comprobar si fue a tiempo.`;
    default: return `${plan} El trabajo terminó el ${fechaCorta(o.fechaReal)} (${textoDias(diasEntre(o.fechaPlan, o.fechaReal))}).`;
  }
}

function explicarNotificacion(o, tolerancia) {
  if (!o.fechaPlan) return 'La orden no tiene fecha planificada en IW39.';
  const limite = fechaCorta(sumarDias(o.fechaPlan, tolerancia));
  switch (o.notificacion.id) {
    case 'porNotificar': return `Todavía no tiene notificaciones en IW47. Hay plazo hasta el ${limite}.`;
    case 'sinNotificar': return `No tiene notificaciones en IW47 y el plazo terminó el ${limite}.`;
    case 'sinFecha': return 'La notificación de IW47 no tiene fecha de creación.';
    default: return `Se notificó el ${fechaCorta(o.fechaNotificada)} (${textoDias(diasEntre(o.fechaPlan, o.fechaNotificada))}). El plazo era hasta el ${limite}.`
      + (o.notificacion.id === 'notificadaTarde' && o.ejecucion.id === 'fecha' ? ' El trabajo se hizo a tiempo, pero se notificó tarde.' : '');
  }
}

// Los puntos que decide el criterio en una orden, y por que
function explicarOrden(o, { tolerancia, hoy }) {
  const ejecutada = estaEjecutada(o);
  const CUMPLE = { clase: 'ok', texto: 'Cumple' };
  const FALTA = { clase: 'bajo', texto: 'Falta' };
  const AUN_NO = { clase: '', texto: 'Aún no' };
  const certificados = o.certificados.length;

  const completada = estaCompletada(o);
  const vencida = !completada && !!o.fechaPlan && diasEntre(o.fechaPlan, hoy) > tolerancia;
  const general = completada ? { clase: 'ok', texto: 'Completada' }
    : vencida ? { clase: 'bajo', texto: 'Vencida' } : { clase: 'medio', texto: 'Pendiente' };

  const puntos = [
    { id: 'orden', nombre: 'Estado de la orden', resultado: general,
      texto: o.estadoOrden === 'ORDEN CERRADA' ? `La orden está cerrada en SAP${o.notificada ? ' y tiene notificación' : ''}: cuenta como completada.`
        : completada ? 'La orden está notificada en SAP: cuenta como completada, aunque falte cerrarla.'
        : `La orden sigue abierta en SAP${o.notificada ? ' y solo tiene notificaciones parciales' : ''}: aún no cuenta como completada.` },
    { id: 'fecha', nombre: 'Ejecución en fecha', resultado: o.ejecucion, texto: explicarEjecucion(o, tolerancia, hoy) },
    { id: 'notificacion', nombre: 'Notificación a tiempo', resultado: o.notificacion, texto: explicarNotificacion(o, tolerancia) },
    { id: 'plan', nombre: 'Plan de mantenimiento', resultado: o.plan ? CUMPLE : FALTA,
      texto: o.plan ? `La orden viene del plan ${o.plan} de SAP.` : 'La orden no viene de un plan de SAP.' },
    { id: 'certificado', nombre: 'Certificado o etiqueta', resultado: certificados ? CUMPLE : ejecutada ? FALTA : AUN_NO,
      texto: certificados ? `Tiene ${plural(certificados, 'archivo', 'archivos')}.`
        : ejecutada ? 'La calibración ya se ejecutó y no tiene certificado ni etiqueta.' : 'Se sube cuando se ejecute la calibración.' },
    { id: 'validacion', nombre: 'Validación de Calidad o metrólogo', resultado: o.validadoPor ? CUMPLE : ejecutada ? FALTA : AUN_NO,
      texto: o.validadoPor ? `Validado por ${o.validadoPor} (${ROLES[o.validadoRol]}).`
        : certificados ? 'El certificado está subido, pero nadie lo ha validado.' : 'Se valida después de subir el certificado o la etiqueta.' }
  ];
  return { puntos, general };
}

// Si uso materiales y que procedimientos tiene, segun el detalle de WCM Preventivo.
// Es informacion: el criterio de metrologia no los exige, no cambian el resultado
function explicarTrabajo(fila) {
  const { repuestos, instrucciones } = fila.criterios;
  const usados = fila.materiales.usados;
  const procedimientos = fila.actividades?.length;
  return [
    { id: 'materiales', nombre: 'Materiales', texto: repuestos.texto,
      resultado: usados ? { clase: 'info', texto: 'Usó materiales' }
        : { clase: '', texto: repuestos.sugerencia === 'cumple' ? 'No usó materiales' : 'Sin dato' } },
    { id: 'procedimientos', nombre: 'Procedimientos', texto: instrucciones.texto,
      resultado: procedimientos ? { clase: 'info', texto: plural(procedimientos, 'procedimiento', 'procedimientos') }
        : { clase: '', texto: fila.actividades ? 'Ninguno' : 'Sin dato' } }
  ];
}
