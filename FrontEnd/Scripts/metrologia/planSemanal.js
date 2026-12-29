// =====================================================
// PLAN SEMANAL DE CALIBRACION (EXCEL)
// =====================================================
// El Excel dice que instrumentos calibrar y cuando. Si se completaron lo dice
// SAP: la orden cerrada, notificada o ambas. Usa estaCompletada y evaluarFechas.
// Una celda del Excel puede traer varias ordenes (800222156 / 800226823): cada una
// va en su fila, con su propio estado. Por eso puede haber mas filas que instrumentos.

const ESTADOS_PLAN = {
  completada: { id: 'completada', clase: 'ok',    texto: 'Completada' },
  pendiente:  { id: 'pendiente',  clase: 'medio', texto: 'Pendiente' },
  vencida:    { id: 'vencida',    clase: 'bajo',  texto: 'Vencida' },
  sinOrden:   { id: 'sinOrden',   clase: '',      texto: 'OT no encontrada' },
  cancelada:  { id: 'cancelada',  clase: '',      texto: 'OT cancelada' }
};

// Una fila por orden de cada instrumento, con su orden de SAP, su estado y si
// coincide con el Excel
function unirConSAP(instrumentos, { data, canceladas = [], toleranciaDias }, hoy) {
  const ordenes = new Map(data.map(o => [o.orden, o]));
  const anuladas = new Set(canceladas);

  const filas = instrumentos.flatMap(i => i.ordenes.length
    ? i.ordenes.map(orden => ({ ...i, orden, instrumento: i })) : [{ ...i, instrumento: i }]);

  return filas.map(i => {
    const sap = ordenes.get(i.orden);
    const completada = !!sap && estaCompletada(sap);
    const id = anuladas.has(i.orden) ? 'cancelada' : !sap ? 'sinOrden' : completada ? 'completada'
      : i.fecha && diasEntre(i.fecha, hoy) > toleranciaDias ? 'vencida' : 'pendiente';

    // Es informacion: ejecutar y notificar tarde no la deja sin completar
    const { ejecucion, notificacion } = sap ? evaluarFechas({ ...sap, fechaPlan: i.fecha }, toleranciaDias, hoy) : {};
    const tarde = completada && (ejecucion.id === 'tarde' || notificacion.id === 'notificadaTarde');

    return { ...i, sap, estado: ESTADOS_PLAN[id], tarde,
      difiere: i.realizado === true && !completada || i.realizado === false && completada };
  });
}

function resumirPlan(filas) {
  const contar = id => filas.filter(i => i.estado.id === id).length;
  return {
    total: filas.length, instrumentos: new Set(filas.map(i => i.instrumento)).size, completadas: contar('completada'), pendientes: contar('pendiente'),
    vencidas: contar('vencida'), sinDato: contar('sinOrden') + contar('cancelada'),
    ordenes: new Set(filas.map(i => i.orden).filter(Boolean)).size
  };
}

const porcentajePlan = r => r.total ? `${numero(r.completadas / r.total * 100, 1)} %` : '—';

const marcaExcel = i => i.realizado == null ? 'Sin marcar' : i.realizado ? 'Realizado' : 'No realizado';
