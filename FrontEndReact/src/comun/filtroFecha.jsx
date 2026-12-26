// =====================================================
// FILTRO DE FECHA: UN MES, TODOS LOS MESES O UN DÍA
// =====================================================
// Las fechas son textos AAAA-MM-DD; las filas sin fecha solo se ven sin mes ni día.

import { useMemo, useState } from 'react';
import { nombreMes } from './formato.js';
import { Boton, Campo, Entrada, Lista } from './ui.jsx';

export function useFiltroFecha(fechas, mesInicial = '') {
  const [elegido, setElegido] = useState(null);   // null = todavía el inicial
  const meses = useMemo(() => [...new Set(fechas.filter(Boolean).map(f => f.slice(0, 7)))].sort().reverse(), [fechas]);

  const { mes: mesElegido, dia } = elegido || { mes: mesInicial, dia: '' };
  const mes = meses.includes(mesElegido) ? mesElegido : '';

  return {
    mes, dia, meses,
    ponerMes: m => setElegido({ mes: m, dia: '' }),
    ponerDia: d => setElegido({ mes: d ? d.slice(0, 7) : mes, dia: d }),
    limpiar: () => setElegido({ mes: '', dia: '' }),
    acepta: fecha => dia ? fecha === dia : !mes || (fecha || '').startsWith(mes)
  };
}

// Conserva lo que se está escribiendo y avisa solo con la fecha completa
export function CampoDia({ valor, alCambiar, ...resto }) {
  const [texto, setTexto] = useState(valor);
  const [anterior, setAnterior] = useState(valor);
  if (valor !== anterior) { setAnterior(valor); setTexto(valor); }

  return <Entrada type="date" value={texto} {...resto} onChange={e => {
    setTexto(e.target.value);
    if (e.target.validity.valid) alCambiar(e.target.value);
  }} />;
}

export function CamposFecha({ filtro, etiquetaDia = 'Día' }) {
  return <>
    <Campo etiqueta="Mes">{id => (
      <Lista id={id} value={filtro.mes} onChange={e => filtro.ponerMes(e.target.value)}
        opciones={[['', 'Todos los meses'], ...filtro.meses.map(m => [m, nombreMes(m)])]} />
    )}</Campo>
    <Campo etiqueta={etiquetaDia}>{id => <>
      <CampoDia id={id} valor={filtro.dia} alCambiar={filtro.ponerDia} />
      {filtro.dia && <Boton variante="texto" className="text-[13px]" onClick={() => filtro.ponerDia('')}>Quitar día</Boton>}
    </>}</Campo>
  </>;
}
