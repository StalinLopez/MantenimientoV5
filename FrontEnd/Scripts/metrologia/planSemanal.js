// =====================================================
// PLAN SEMANAL DE CALIBRACION (EXCEL)
// =====================================================
// El estado y el cumplimiento son los marcados en el Excel; no usan SAP.

const ESTADOS_PLAN = {
  si:  { id: 'si',  clase: 'ok',    texto: 'Realizado' },
  no:  { id: 'no',  clase: 'bajo',  texto: 'No realizado' },
  sin: { id: 'sin', clase: 'medio', texto: 'Sin marcar' }
};

const estadoPlan = i => ESTADOS_PLAN[i.realizado == null ? 'sin' : i.realizado ? 'si' : 'no'];

// Igual que el resumen del Excel: realizados entre los que ya tienen marca
function cumplimientoPlan(instrumentos) {
  const contar = id => instrumentos.filter(i => estadoPlan(i).id === id).length;
  const si = contar('si'), no = contar('no');
  return { total: instrumentos.length, si, no, sin: contar('sin'), cumplimiento: si + no ? si / (si + no) : null };
}

const porcentajePlan = r => r.cumplimiento == null ? '—' : `${numero(Math.floor(r.cumplimiento * 1000) / 10, 1)} %`;
