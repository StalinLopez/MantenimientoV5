// =====================================================
// CALCULOS DEL MODULO METROLOGIA
// =====================================================
// Funciones puras: no consultan la API ni tocan la pagina.
// Usa las utilidades de wcmPreventivo/calculos.js

const SERVICIOS = { AIRE: 'Aire', VAPOR: 'Vapor', FRIO: 'Frío', ELECTRICIDAD: 'Electricidad', AGUA: 'Agua', OTRO: 'Otro' };
const SERVICIOS_CHECKLIST = ['AIRE', 'VAPOR', 'FRIO', 'ELECTRICIDAD', 'AGUA'];
const TIPOS_CALIBRACION = { INTERNA: 'Interna', EXTERNA: 'Externa' };
const ROLES = { CALIDAD: 'Calidad', METROLOGO: 'Metrólogo' };

// Estado de tiempo de la API de ordenes -> estado de la calibracion
const ESTADOS = {
  'DENTRO DE TIEMPO': { id: 'fecha',     clase: 'ok',    texto: 'En fecha' },
  'FUERA DE TIEMPO':  { id: 'tarde',     clase: 'bajo',  texto: 'Tarde' },
  'VENCIDA':          { id: 'vencida',   clase: 'bajo',  texto: 'Vencida' },
  'POR NOTIFICAR':    { id: 'pendiente', clase: 'medio', texto: 'Por ejecutar' },
  'REVISAR':          { id: 'sinFecha',  clase: 'medio', texto: 'Sin fecha de cierre' }
};

const estadoDe = o => ESTADOS[o.estadoTiempo];
const estaEjecutada = o => ['fecha', 'tarde', 'sinFecha'].includes(estadoDe(o).id);

// Resultado de un grupo de ordenes contra el criterio del checklist.
// Las que aun estan en plazo no cuentan: el resultado es parcial.
// Una ejecutada sin fecha de cierre cuenta como no cumplida: no se puede probar.
function evaluarMetrologia(ordenes) {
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

  return {
    total: ordenes.length, enFecha, exigibles, pendientes, cumplimiento, evidencias,
    tarde: contar('tarde'), vencidas: contar('vencida'), sinFecha: contar('sinFecha'),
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

// Explica la fecha. finTrabajo = fin del trabajo segun las notificaciones de IW47:
// la fecha que se evalua es la de contabilizacion, que puede ser posterior.
function explicarFecha(o, tolerancia, hoy, finTrabajo) {
  if (!o.fechaPlan) return 'La orden no tiene fecha planificada en IW39.';
  const limite = sumarDias(o.fechaPlan, tolerancia);
  const plan = `Planificada para el ${fechaCorta(o.fechaPlan)}, con plazo hasta el ${fechaCorta(limite)} (${plural(tolerancia, 'día', 'días')} de tolerancia).`;

  switch (estadoDe(o).id) {
    case 'pendiente': return `${plan} Aún no se ejecuta y sigue en plazo.`;
    case 'vencida': return `${plan} El plazo venció hace ${plural(diasEntre(limite, hoy), 'día', 'días')} y SAP no la tiene notificada ni cerrada.`;
    case 'sinFecha': return `${plan} SAP la da por ejecutada, pero sin fecha: no se puede comprobar si fue a tiempo.`;
  }

  const cuando = o.dias > 0 ? `${plural(o.dias, 'día', 'días')} después de lo planificado`
    : o.dias < 0 ? `${plural(-o.dias, 'día', 'días')} antes de lo planificado` : 'el mismo día planificado';
  const texto = `${plan} SAP registra el cierre el ${fechaCorta(o.fechaReal)}, ${cuando}.`;
  if (!finTrabajo || finTrabajo === o.fechaReal) return texto;

  const aTiempo = diasEntre(o.fechaPlan, finTrabajo) <= tolerancia;
  return `${texto} Según IW47, el trabajo terminó el ${fechaCorta(finTrabajo)}` + (
    estadoDe(o).id === 'tarde' && aTiempo ? ': se hizo a tiempo, pero se notificó tarde.' : '.');
}

// Los cuatro puntos que decide el criterio en una orden, y por que
function explicarOrden(o, { tolerancia, hoy, finTrabajo }) {
  const ejecutada = estaEjecutada(o);
  const CUMPLE = { clase: 'ok', texto: 'Cumple' };
  const FALTA = { clase: 'bajo', texto: 'Falta' };
  const AUN_NO = { clase: '', texto: 'Aún no' };
  const certificados = o.certificados.length;

  const puntos = [
    { id: 'fecha', nombre: 'Ejecución en fecha', resultado: estadoDe(o), texto: explicarFecha(o, tolerancia, hoy, finTrabajo) },
    { id: 'plan', nombre: 'Plan de mantenimiento', resultado: o.plan ? CUMPLE : FALTA,
      texto: o.plan ? `La orden viene del plan ${o.plan} de SAP.` : 'La orden no viene de un plan de SAP.' },
    { id: 'certificado', nombre: 'Certificado o etiqueta', resultado: certificados ? CUMPLE : ejecutada ? FALTA : AUN_NO,
      texto: certificados ? `Tiene ${plural(certificados, 'archivo', 'archivos')}.`
        : ejecutada ? 'La calibración ya se ejecutó y no tiene certificado ni etiqueta.' : 'Se sube cuando se ejecute la calibración.' },
    { id: 'validacion', nombre: 'Validación de Calidad o metrólogo', resultado: o.validadoPor ? CUMPLE : ejecutada ? FALTA : AUN_NO,
      texto: o.validadoPor ? `Validado por ${o.validadoPor} (${ROLES[o.validadoRol]}).`
        : certificados ? 'El certificado está subido, pero nadie lo ha validado.' : 'Se valida después de subir el certificado o la etiqueta.' }
  ];

  // En plazo no se juzga todavia
  const estado = estadoDe(o).id;
  const general = estado === 'pendiente' ? { clase: 'medio', texto: 'Por ejecutar' }
    : estado === 'fecha' && puntos.slice(1).every(p => p.resultado === CUMPLE) ? CUMPLE
    : { clase: 'bajo', texto: 'No cumple' };
  return { puntos, general };
}
