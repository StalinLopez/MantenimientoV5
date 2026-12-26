import { useCallback, useEffect, useRef, useState } from 'react';
import { borrarCache } from '../../comun/api.js';
import { CampoDia } from '../../comun/filtroFecha.jsx';
import { fechaCorta, fechaHora, hoyLocal, nombreMes, ultimoDiaDe } from '../../comun/formato.js';
import { Boton, Lista, Mensaje, Nota, Pildora } from '../../comun/ui.jsx';
import { leerParametros, leerRevisiones } from './almacen.js';
import { cargarMeses, mesesDisponibles, traerOrdenes } from './datos.js';

export const RESULTADOS = {
  fuera: { tono: '', texto: 'Sin elegir' },
  pendiente: { tono: 'medio', texto: 'Pendiente' },
  cumple: { tono: 'ok', texto: 'Cumple' },
  no: { tono: 'bajo', texto: 'No cumple' }
};
export const Resultado = ({ estado }) => <Pildora tono={RESULTADOS[estado].tono}>{RESULTADOS[estado].texto}</Pildora>;

export const TIPOS_EVIDENCIA = { ANTES: 'Foto antes', DESPUES: 'Foto después', PDA: 'PDA' };
export const MARCAS = { cumple: 'Cumple', no: 'No cumple', na: 'No aplica' };

export const AvisoTablas = () => (
  <Mensaje tipo="aviso">Todavía no se pueden guardar revisiones: falta ejecutar Backend/wcmPreventivo/tablas.sql en Neon.</Mensaje>
);

const TODOS = 'todos';

function armarPeriodo({ mes, dia }, meses) {
  const todos = mes === TODOS;
  return {
    dia,
    meses: todos ? meses : [mes],
    mesCompleto: !dia && !todos,   // el puntaje del checklist es mensual
    nombre: dia ? fechaCorta(dia) : todos ? 'Todos los meses' : nombreMes(mes),
    archivo: dia || mes
  };
}

// Se recuerda al pasar de una página a otra
function eleccionInicial(meses) {
  const guardado = sessionStorage.getItem('wcm-mes');
  // Por defecto el mes anterior: es el que ya se puede evaluar completo
  const mes = guardado === TODOS || meses.includes(guardado) ? guardado
    : meses.find(m => m < hoyLocal().slice(0, 7)) || meses[0];
  const dia = sessionStorage.getItem('wcm-dia') || '';
  return { mes, dia: dia.startsWith(mes) ? dia : '' };
}

// Datos de SAP y revisiones del período. Con líneas críticas definidas se muestran
// solo esas, más las órdenes de otras líneas que ya estaban en la muestra.
async function cargarPeriodo(periodo, parametros) {
  const [sap, todas] = await Promise.all([cargarMeses(periodo.meses, parametros), leerRevisiones(periodo.meses)]);
  const delPeriodo = sap.filas.filter(f => f.orden.fechaPlanilla.startsWith(periodo.dia));
  const revisiones = revisionesDelPeriodo(todas, delPeriodo, periodo);

  const criticas = parametros.lineasCriticas;
  const enMuestra = new Set(revisiones.map(r => r.orden));
  const filas = criticas.length
    ? delPeriodo.filter(f => criticas.includes(f.linea) || enMuestra.has(f.orden.orden))
    : delPeriodo;
  return { periodo, filas, revisiones, actualizado: sap.actualizado };
}

// Con un día elegido, solo las revisiones de las órdenes de ese día
function revisionesDelPeriodo(revisiones, filas, periodo) {
  if (!periodo.dia) return revisiones;
  const delDia = new Set(filas.map(f => f.orden.orden));
  return revisiones.filter(r => delDia.has(r.orden));
}

// Estado común del Resumen y de Órdenes por verificar
export function usePeriodoWcm() {
  const [base, setBase] = useState(null);           // { meses, parametros, sinTablas }
  const [eleccion, setEleccion] = useState(null);   // { mes, dia }
  const [datos, setDatos] = useState(null);         // { periodo, filas, revisiones, actualizado }
  const [cargando, setCargando] = useState(true);
  const [mensaje, setMensaje] = useState({ tipo: 'cargando', texto: 'Consultando los datos de SAP…' });
  const [version, setVersion] = useState(0);
  const turno = useRef(0);

  const fallar = useCallback(error => {
    console.error(error);
    setCargando(false);
    setMensaje({ tipo: 'error', texto: error.message });
  }, []);

  useEffect(() => {
    let vigente = true;
    Promise.all([leerParametros(), traerOrdenes()]).then(([guardado, ordenes]) => {
      if (!vigente) return;
      const meses = mesesDisponibles(ordenes);
      if (!meses.length) throw new Error('No hay órdenes preventivas cargadas hasta este mes.');
      setBase({ ...guardado, meses });
      setEleccion(e => e || eleccionInicial(meses));
    }).catch(e => { if (vigente) fallar(e); });
    return () => { vigente = false; };
  }, [version, fallar]);

  useEffect(() => {
    if (!base || !eleccion) return;
    const mio = ++turno.current;
    const periodo = armarPeriodo(eleccion, base.meses);
    sessionStorage.setItem('wcm-mes', eleccion.mes);
    sessionStorage.setItem('wcm-dia', eleccion.dia);
    setCargando(true);
    setMensaje({ tipo: 'cargando', texto: `Consultando SAP: ${periodo.nombre}…` });
    cargarPeriodo(periodo, base.parametros).then(nuevos => {
      if (mio !== turno.current) return;   // ya se eligió otro mes o día
      setDatos(nuevos);
      setCargando(false);
      setMensaje({ texto: '' });
    }).catch(e => { if (mio === turno.current) fallar(e); });
    return () => { turno.current++; };
  }, [base, eleccion, fallar]);

  return {
    datos, cargando, mensaje, setMensaje, eleccion,
    meses: base?.meses || [], sinTablas: base?.sinTablas,

    elegirMes: mes => setEleccion({ mes, dia: '' }),
    elegirDia: dia => {
      const mes = dia.slice(0, 7);
      if (!dia) setEleccion({ ...eleccion, dia });
      else if (base.meses.includes(mes)) setEleccion({ mes, dia });
      else setMensaje({ tipo: 'aviso', texto: `No hay órdenes preventivas en ${nombreMes(mes).toLowerCase()}.` });
    },
    actualizar: async () => {
      setCargando(true);
      setMensaje({ tipo: 'cargando', texto: 'Consultando los datos de SAP…' });
      await borrarCache();
      setVersion(v => v + 1);
    },
    refrescarRevisiones: async () => {
      const todas = await leerRevisiones(datos.periodo.meses);
      setDatos(d => ({ ...d, revisiones: revisionesDelPeriodo(todas, d.filas, d.periodo) }));
    }
  };
}

export function ElegirPeriodo({ wcm }) {
  if (!wcm.eleccion) return null;
  return <>
    <Lista aria-label="Mes" className="w-auto" value={wcm.eleccion.mes} onChange={e => wcm.elegirMes(e.target.value)}
      opciones={[[TODOS, 'Todos los meses'], ...wcm.meses.map(m => [m, nombreMes(m)])]} />
    <CampoDia aria-label="Día planificado" className="w-auto" valor={wcm.eleccion.dia} alCambiar={wcm.elegirDia}
      min={`${wcm.meses.at(-1)}-01`} max={ultimoDiaDe(wcm.meses[0])} />
    {wcm.eleccion.dia && <Boton variante="texto" onClick={() => wcm.elegirDia('')}>Quitar día</Boton>}
  </>;
}

export const UltimaCarga = ({ fecha }) => <Nota>Última carga de IW47: <strong>{fechaHora(fecha)}</strong></Nota>;
