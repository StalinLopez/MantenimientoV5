// =====================================================
// ÁREAS DE MANTENIMIENTO SEGÚN EL PUESTO DE TRABAJO DE SAP
// =====================================================
// El puesto llega como código en la orden (E_MEC 03, E_ELE 01...) y como nombre
// del área en el aviso sin orden (Mecánico...). Cualquier otro valor queda
// "Sin clasificar".

const AREAS = {
  E_MEC: 'Mecánico',
  E_ELE: 'Eléctrico',
  E_SOP: 'Soplado',
  E_IEF: 'Infraestructura',
  E_AUT: 'Automatización',
  E_INS: 'Instrumentación',
  E_OPE: 'Operativo',
  E_ACM: 'Calidad'
};
const SIN_AREA = 'Sin clasificar';

function areaDe(puesto) {
  const texto = String(puesto ?? '').trim();
  const nombre = texto.toLowerCase();
  return AREAS[texto.slice(0, 5).toUpperCase()]
    || Object.values(AREAS).find(area => area.toLowerCase() === nombre)
    || SIN_AREA;
}
