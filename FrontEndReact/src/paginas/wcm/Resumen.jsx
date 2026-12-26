import { Fragment, useState } from 'react';
import { Link } from 'react-router-dom';
import { agrupar, numero, plural } from '../../comun/formato.js';
import { Boton, Celda, Kpi, Mensaje, Nota, Pagina, Tabla, Tarjeta } from '../../comun/ui.jsx';
import { CRITERIOS, PESO_CRITERIO, PUNTAJE_MAXIMO, resumenRevisiones } from './calculos.js';
import { AvisoTablas, ElegirPeriodo, UltimaCarga, usePeriodoWcm } from './comun.jsx';
import Reporte, { prepararFotos } from './Reporte.jsx';

function Indicadores({ filas, revisiones, periodo }) {
  const r = resumenRevisiones(revisiones);
  const preventivas = filas.filter(f => !f.autonoma).length;
  const conPuntaje = periodo.mesCompleto && r.puntaje != null;
  return (
    <section aria-label="Avance de la revisión" className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Kpi nombre="Órdenes preventivas" valor={numero(preventivas)} nota={`Además hay ${numero(filas.length - preventivas)} de mantenimiento autónomo`} />
      <Kpi nombre="Órdenes en la muestra" valor={numero(r.muestra)} nota={r.muestra
        ? `${plural(r.revisadas, 'revisada', 'revisadas')} · ${plural(r.muestra - r.revisadas, 'pendiente', 'pendientes')}` : 'Elija órdenes para empezar'} />
      <Kpi nombre="Órdenes revisadas que cumplen" valor={r.porcentaje == null ? '—' : `${numero(r.porcentaje, 1)} %`}
        nota={r.revisadas ? `${r.cumplen} de ${plural(r.revisadas, 'orden revisada', 'órdenes revisadas')}` : 'Aún no hay órdenes revisadas'} />
      <Kpi destacado nombre="Puntaje para el checklist" valor={conPuntaje ? <>{r.puntaje} <small className="text-lg text-[#e3d8ec]">/ {PUNTAJE_MAXIMO}</small></> : '—'}
        nota={!periodo.mesCompleto ? 'El puntaje es mensual: elija un mes completo'
          : !conPuntaje ? 'Se obtiene de sus marcas, no de SAP'
          : `${numero(r.ponderado, 2)} de ${PESO_CRITERIO} puntos` + (r.revisadas < r.muestra ? ' · parcial' : '')} />
    </section>
  );
}

function Caracteristicas({ filas, revisiones, porOrden }) {
  // Lo que dice SAP se cuenta en la muestra; sin muestra, en todo el período
  const enMuestra = revisiones.map(r => porOrden.get(r.orden)).filter(Boolean);
  const base = enMuestra.length ? enMuestra : filas.filter(f => !f.autonoma);
  const sap = (c, sugerencia) => numero(base.filter(f => f.criterios[c.id].sugerencia === sugerencia).length);
  const marcas = (c, marca) => revisiones.filter(r => r.marcas[c.id] === marca).length;
  const num = titulo => ({ titulo, num: true });

  return (
    <Tarjeta className="mb-4" titulo="Características que pide el checklist" nota={enMuestra.length
      ? 'Sugerencias de SAP sobre las órdenes de la muestra' : 'Sin muestra: sugerencias de SAP sobre todas las preventivas del período'}>
      <Tabla minimo={980} columnas={[{ titulo: 'Característica' }, { titulo: 'Transacción' }, num('SAP: cumple'), num('SAP: no cumple'), num('SAP: no aplica'), num('Comprobar'),
        num('Revisión: cumple'), num('Revisión: no cumple'), num('No aplica / falta')]}>
        {CRITERIOS.map((c, i) => (
          <Fragment key={c.id}>
            {c.fase !== CRITERIOS[i - 1]?.fase && <tr><th colSpan={9} scope="rowgroup" className="bg-[#f4f8fc] px-3 py-2 text-left font-semibold">{c.fase}</th></tr>}
            <tr>
              <Celda className="font-medium">{c.nombre}</Celda>
              <Celda className="text-suave">{c.fuente}</Celda>
              <Celda num className="text-verde">{sap(c, 'cumple')}</Celda>
              <Celda num className="text-rojo">{sap(c, 'no')}</Celda>
              <Celda num>{sap(c, 'na')}</Celda>
              <Celda num className="text-naranja">{sap(c, 'revisar')}</Celda>
              <Celda num className="border-l border-l-borde-campo text-verde">{marcas(c, 'cumple')}</Celda>
              <Celda num className="text-rojo">{marcas(c, 'no')}</Celda>
              <Celda num>{marcas(c, 'na')} / {marcas(c, undefined)}</Celda>
            </tr>
          </Fragment>
        ))}
      </Tabla>
      <Nota className="mt-3">Puntaje: 3 si cumple el 100 % de lo verificado, 1 desde el 80 %, 0 por debajo del 80 %.</Nota>
    </Tarjeta>
  );
}

function Lineas({ filas, revisiones }) {
  const porOrden = new Map(revisiones.map(r => [r.orden, r]));
  const lineas = [...agrupar(filas.filter(f => !f.autonoma || porOrden.has(f.orden.orden)), f => f.linea)].map(([linea, lista]) => ({
    linea, total: lista.length, ...resumenRevisiones(lista.map(f => porOrden.get(f.orden.orden)).filter(Boolean))
  })).sort((a, b) => b.muestra - a.muestra || b.total - a.total);
  const num = titulo => ({ titulo, num: true });

  return (
    <Tarjeta titulo="Líneas y áreas">
      <Tabla columnas={[{ titulo: 'Línea / área' }, num('Órdenes'), num('Muestra'), num('Revisadas'), num('Cumplen')]} vacia="No hay órdenes preventivas en este período.">
        {lineas.map(l => (
          <tr key={l.linea}>
            <Celda><Link className="font-medium text-azul hover:underline" to={`/wcm/ordenes?${new URLSearchParams({ linea: l.linea })}`}>{l.linea}</Link></Celda>
            <Celda num>{numero(l.total)}</Celda><Celda num>{l.muestra}</Celda><Celda num>{l.revisadas}</Celda><Celda num>{l.cumplen}</Celda>
          </tr>
        ))}
      </Tabla>
    </Tarjeta>
  );
}

function Mejoras({ revisiones, porOrden }) {
  const conPda = revisiones.filter(r => r.evidencias.some(e => e.tipo === 'PDA')).length;
  const conFoto = revisiones.filter(r => r.evidencias.some(e => e.tipo !== 'PDA')).length;
  const conMejora = revisiones.filter(r => r.accionMejora);
  return (
    <Tarjeta titulo="Acciones para mejorar el plan" nota={`${plural(conPda, 'orden con PDA', 'órdenes con PDA')} · ${conFoto} con fotos`}>
      <ul className="divide-y divide-borde">
        {conMejora.map(r => (
          <li key={r.orden} className="py-2.5 wrap-anywhere">
            <Link className="text-azul hover:underline" to={`/wcm/ordenes/${r.orden}`}>{r.orden}</Link> <span className="text-[12.5px] text-suave">{porOrden.get(r.orden)?.orden.descripcionEquipo}</span>
            <p className="mt-1">{r.accionMejora}</p>
          </li>
        ))}
        {!conMejora.length && <li><Nota>Aún no hay acciones de mejora anotadas en las órdenes de este período.</Nota></li>}
      </ul>
    </Tarjeta>
  );
}

export default function Resumen() {
  const wcm = usePeriodoWcm();
  const { datos, cargando, mensaje, setMensaje } = wcm;
  const [reporte, setReporte] = useState(null);   // { datos, fotos }
  const [preparando, setPreparando] = useState(false);

  async function generar() {
    if (!datos.revisiones.length) {
      setMensaje({ tipo: 'error', texto: 'Elija al menos una orden para la muestra antes de generar el reporte.' });
      return;
    }
    setPreparando(true);
    try {
      setReporte({ datos, fotos: await prepararFotos(datos.revisiones) });
    } catch (e) {
      console.error(e);
      setMensaje({ tipo: 'error', texto: e.message });
    }
    setPreparando(false);
  }

  const terminar = () => {
    for (const url of reporte.fotos.values()) URL.revokeObjectURL(url);
    setReporte(null);
  };

  const porOrden = new Map(datos?.filas.map(f => [f.orden.orden, f]));

  return <>
    <div className={reporte ? 'print:hidden' : undefined}>
      <Pagina titulo="Mantenimiento preventivo" antetitulo="Tecnología y gestión de activos · Pilar 2" acciones={<>
        <ElegirPeriodo wcm={wcm} />
        <Boton variante="linea" disabled={cargando} onClick={wcm.actualizar}>Actualizar datos</Boton>
        <Boton disabled={!datos || cargando || preparando} onClick={generar}>{preparando ? 'Preparando…' : 'Generar reporte'}</Boton>
      </>}>
        {wcm.sinTablas && <AvisoTablas />}
        <Mensaje tipo={mensaje.tipo}>{mensaje.texto}</Mensaje>
        {datos && <div className={cargando ? 'opacity-60' : undefined}>
          <Indicadores {...datos} />
          <Caracteristicas {...datos} porOrden={porOrden} />
          <div className="mb-3 grid gap-4 xl:grid-cols-2"><Lineas {...datos} /><Mejoras {...datos} porOrden={porOrden} /></div>
          <UltimaCarga fecha={datos.actualizado} />
        </div>}
      </Pagina>
    </div>
    {reporte && <Reporte {...reporte} alTerminar={terminar} />}
  </>;
}
