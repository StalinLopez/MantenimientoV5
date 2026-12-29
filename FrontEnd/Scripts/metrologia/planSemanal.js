// =====================================================
// PLAN SEMANAL DE CALIBRACION (EXCEL)
// =====================================================
// El Excel dice que instrumentos calibrar y cuando. Si se completaron lo dice
// SAP: la orden cerrada, notificada o ambas. Usa estaCompletada y evaluarFechas.
// Una celda del Excel puede traer varias ordenes (800222156 / 800226823). El
// Excel no dice cual es de cada instrumento: valen todas para todo el grupo, y
// el instrumento se completa cuando lo estan todas. Las canceladas no se esperan.

const ESTADOS_PLAN = {
  completada: { id: 'completada', clase: 'ok',    texto: 'Completada' },
  pendiente:  { id: 'pendiente',  clase: 'medio', texto: 'Pendiente' },
  vencida:    { id: 'vencida',    clase: 'bajo',  texto: 'Vencida' },
  sinOrden:   { id: 'sinOrden',   clase: '',      texto: 'OT no encontrada' },
  cancelada:  { id: 'cancelada',  clase: '',      texto: 'OT cancelada' }
};

// Agrega a cada instrumento sus ordenes de SAP, su estado y si coincide con el Excel
function unirConSAP(instrumentos, { data, canceladas = [], toleranciaDias }, hoy) {
  const ordenes = new Map(data.map(o => [o.orden, o]));
  const anuladas = new Set(canceladas);

  return instrumentos.map(i => {
    const plazoVencido = !!i.fecha && diasEntre(i.fecha, hoy) > toleranciaDias;
    const detalle = i.ordenes.map(orden => {
      const sap = ordenes.get(orden);
      const id = anuladas.has(orden) ? 'cancelada' : !sap ? 'sinOrden' : estaCompletada(sap) ? 'completada'
        : plazoVencido ? 'vencida' : 'pendiente';
      return { orden, sap, estado: ESTADOS_PLAN[id] };
    });
    const vigentes = detalle.filter(d => d.estado.id !== 'cancelada');
    const completada = vigentes.length > 0 && vigentes.every(d => d.estado.id === 'completada');
    const id = completada ? 'completada' : vigentes.some(d => d.sap) ? (plazoVencido ? 'vencida' : 'pendiente')
      : detalle.length && !vigentes.length ? 'cancelada' : 'sinOrden';

    // Es informacion: ejecutar y notificar tarde no la deja sin completar
    const tarde = completada && vigentes.some(({ sap }) => {
      const { ejecucion, notificacion } = evaluarFechas({ ...sap, fechaPlan: i.fecha }, toleranciaDias, hoy);
      return ejecucion.id === 'tarde' || notificacion.id === 'notificadaTarde';
    });

    return { ...i, detalle, estado: ESTADOS_PLAN[id], tarde,
      difiere: i.realizado === true && !completada || i.realizado === false && completada };
  });
}

function resumirPlan(instrumentos) {
  const contar = id => instrumentos.filter(i => i.estado.id === id).length;
  return {
    total: instrumentos.length, completadas: contar('completada'), pendientes: contar('pendiente'),
    vencidas: contar('vencida'), sinDato: contar('sinOrden') + contar('cancelada'),
    ordenes: new Set(instrumentos.flatMap(i => i.ordenes)).size
  };
}

const porcentajePlan = r => r.total ? `${numero(r.completadas / r.total * 100, 1)} %` : '—';

const marcaExcel = i => i.realizado == null ? 'Sin marcar' : i.realizado ? 'Realizado' : 'No realizado';
