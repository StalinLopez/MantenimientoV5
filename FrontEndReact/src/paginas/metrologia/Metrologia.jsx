import { useCallback, useEffect, useMemo, useState } from 'react';
import { pedir } from '../../comun/api.js';
import { CampoDia, useFiltroFecha } from '../../comun/filtroFecha.jsx';
import { agrupar, fechaCorta, hoyLocal, nombreMes, normalizar, numero, plural } from '../../comun/formato.js';
import { Boton, Campo, Celda, Chico, Entrada, Kpi, Lista, Mensaje, Nota, Pagina, Pildora, Tabla, Tarjeta } from '../../comun/ui.jsx';
import { MINIMO_CUMPLIMIENTO, PUNTAJE_MAXIMO } from '../wcm/calculos.js';
import { estadoDe, ESTADOS, estaEjecutada, etapaExterna, evaluarMetrologia, externasPorCoordinar, SERVICIOS, SERVICIOS_CHECKLIST, TIPOS_CALIBRACION } from './calculos.js';
import Registro from './Registro.jsx';

const SIN_FILTROS = { servicio: '', calibracion: '', estado: '', texto: '' };
const VACIO = { exigidas: [], otras: [], toleranciaDias: 0, sinTablas: false };

const Tono = ({ de }) => <Pildora tono={de.clase}>{de.texto}</Pildora>;

function motivoPuntaje(r) {
  if (r.cumplimiento < MINIMO_CUMPLIMIENTO) return 'Menos del 80 % en fecha';
  if (r.puntaje === 0) return 'Falta completar evidencias';
  return r.puntaje === PUNTAJE_MAXIMO ? '100 % en fecha y evidencias completas' : 'Desde 80 % en fecha y evidencias completas';
}

function estadoCertificado(o) {
  if (o.validadoPor) return { clase: 'ok', texto: 'Validado' };
  if (o.certificados.length) return { clase: 'medio', texto: 'Por validar' };
  return estaEjecutada(o) ? { clase: 'bajo', texto: 'Falta' } : { clase: '', texto: 'Aún no' };
}

function Resultado({ r, toleranciaDias, mesCompleto }) {
  const conPuntaje = mesCompleto && r.puntaje != null;
  return (
    <section aria-label="Resultado del período" className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Kpi nombre="Calibraciones planificadas" valor={numero(r.total)}
        nota={r.pendientes ? `${numero(r.pendientes)} por ejecutar, aún en plazo` : 'Ninguna por ejecutar'} />
      <Kpi nombre="Ejecutadas en fecha" valor={r.cumplimiento == null ? '—' : `${numero(Math.floor(r.cumplimiento * 1000) / 10, 1)} %`}
        nota={r.exigibles ? `${r.enFecha} de ${r.exigibles}, con tolerancia de ${plural(toleranciaDias, 'día', 'días')}` : 'Aún no hay calibraciones que evaluar'} />
      <Kpi nombre="Fuera de fecha" valor={numero(r.exigibles - r.enFecha)}
        nota={[`${r.tarde} tarde`, plural(r.vencidas, 'vencida', 'vencidas'), r.sinFecha && `${r.sinFecha} sin fecha de cierre`].filter(Boolean).join(' · ')} />
      <Kpi destacado nombre="Puntaje para el checklist" valor={conPuntaje ? <>{r.puntaje} <small className="text-lg text-[#e3d8ec]">/ {PUNTAJE_MAXIMO}</small></> : '—'}
        nota={!mesCompleto ? 'El puntaje es mensual: elija un mes completo'
          : !conPuntaje ? 'Aún no hay calibraciones que evaluar'
          : motivoPuntaje(r) + (r.pendientes ? ' · parcial' : '')} />
    </section>
  );
}

function Evidencias({ r }) {
  const deEjecutadas = n => r.ejecutadas ? `${n} de ${plural(r.ejecutadas, 'calibración ejecutada', 'calibraciones ejecutadas')}` : 'Aún no hay calibraciones ejecutadas';
  const lista = [
    ['Plan de mantenimiento de metrología', r.evidencias.plan, `${r.conPlan} de ${plural(r.total, 'orden viene', 'órdenes vienen')} de un plan de SAP`],
    ['Certificados y etiquetas de calibración', r.evidencias.certificados, deEjecutadas(r.conCertificado)],
    ['Validación de Calidad o metrólogo', r.evidencias.validacion, deEjecutadas(r.validadas)]
  ];
  return (
    <Tarjeta titulo="Evidencias que pide el checklist">
      <ul className="divide-y divide-borde">
        {lista.map(([nombre, completa, detalle]) => (
          <li key={nombre} className="flex items-center justify-between gap-3 py-2.5">
            <div><span className="font-medium">{nombre}</span><Nota>{detalle}</Nota></div>
            <Tono de={completa ? { clase: 'ok', texto: 'Completa' } : { clase: 'bajo', texto: 'Falta' }} />
          </li>
        ))}
      </ul>
      <Nota className="mt-3">Puntaje: 3 con el 100 % en fecha y las tres evidencias, 1 desde el 80 % con las tres evidencias, 0 por debajo del 80 % o si falta una evidencia.</Nota>
    </Tarjeta>
  );
}

function Servicios({ lista }) {
  const grupos = agrupar(lista, o => o.servicio);
  // Los cinco del checklist salen siempre: si uno no tiene plan, se nota
  const claves = [...SERVICIOS_CHECKLIST, ...['OTRO', ''].filter(s => grupos.has(s))];
  return (
    <Tarjeta titulo="Cumplimiento por servicio">
      <Tabla columnas={[{ titulo: 'Servicio' }, { titulo: 'Planificadas', num: true }, { titulo: 'En fecha', num: true }, { titulo: 'Con certificado', num: true }, { titulo: 'Validadas', num: true }]}>
        {claves.map(s => {
          const r = evaluarMetrologia(grupos.get(s) || []);
          return (
            <tr key={s}>
              <Celda className="font-medium">{SERVICIOS[s] || 'Sin asignar'}</Celda>
              {r.total ? <>
                <Celda num>{r.total}</Celda><Celda num>{r.enFecha} de {r.exigibles}</Celda>
                <Celda num>{r.conCertificado} de {r.ejecutadas}</Celda><Celda num>{r.validadas} de {r.ejecutadas}</Celda>
              </> : <Celda num colSpan={4} className="text-suave">Sin calibraciones en el período</Celda>}
            </tr>
          );
        })}
      </Tabla>
    </Tarjeta>
  );
}

// No depende del mes elegido: sirve para anticiparse
function Externas({ ordenes, abrir }) {
  const hoy = hoyLocal();
  const lista = externasPorCoordinar(ordenes, hoy);
  if (!lista.length) return null;
  return (
    <Tarjeta className="mb-4" titulo="Calibraciones externas por coordinar" nota="Atrasadas y de los próximos 45 días">
      <ul className="divide-y divide-borde">
        {lista.map(o => (
          <li key={o.orden} className="flex items-center justify-between gap-3 py-2.5">
            <div>
              <button type="button" className="text-left text-azul hover:underline" onClick={() => abrir(o.orden)}>{o.descripcion || o.orden}</button>
              <Nota>Planificada {fechaCorta(o.fechaPlan)} · {o.proveedor || 'Sin proveedor'}</Nota>
            </div>
            <Tono de={etapaExterna(o, hoy)} />
          </li>
        ))}
      </ul>
    </Tarjeta>
  );
}

const COLUMNAS = ['Orden', 'Instrumento', 'Servicio', 'Calibración', 'Planificada', 'Ejecutada', 'Estado', 'Certificado', ''].map(titulo => ({ titulo }));

function Calibraciones({ base, hayOrdenes, abrir }) {
  const [filtros, setFiltros] = useState(SIN_FILTROS);
  const campo = nombre => ({ value: filtros[nombre], onChange: e => setFiltros({ ...filtros, [nombre]: e.target.value }) });
  const cumple = (elegido, valor) => !elegido || (elegido === 'SIN' ? !valor : valor === elegido);
  const texto = normalizar(filtros.texto);

  const lista = base.filter(o => cumple(filtros.servicio, o.servicio) && cumple(filtros.calibracion, o.calibracion)
    && (!filtros.estado || estadoDe(o).id === filtros.estado)
    && normalizar(`${o.orden} ${o.plan} ${o.descripcion} ${o.equipo} ${o.descripcionEquipo} ${o.ubicacion} ${o.proveedor}`).includes(texto));

  return <>
    <Tarjeta className="mb-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Campo etiqueta="Servicio">{id => <Lista id={id} {...campo('servicio')} opciones={[['', 'Todos'], ...Object.entries(SERVICIOS), ['SIN', 'Sin asignar']]} />}</Campo>
        <Campo etiqueta="Calibración">{id => <Lista id={id} {...campo('calibracion')} opciones={[['', 'Todas'], ...Object.entries(TIPOS_CALIBRACION), ['SIN', 'Sin asignar']]} />}</Campo>
        <Campo etiqueta="Estado">{id => <Lista id={id} {...campo('estado')} opciones={[['', 'Todos'], ...Object.values(ESTADOS).map(e => [e.id, e.texto])]} />}</Campo>
        <Campo etiqueta="Buscar">{id => <Entrada id={id} type="search" placeholder="Orden, plan o equipo" {...campo('texto')} />}</Campo>
      </div>
    </Tarjeta>
    <Tarjeta sinRelleno className="overflow-hidden">
      <Tabla columnas={COLUMNAS} minimo={1060}
        vacia={hayOrdenes ? 'No hay calibraciones con estos filtros.' : 'No hay órdenes con PLAN 01 en el texto de la orden ni en su plan.'}>
        {lista.map(o => (
          <tr key={o.orden} className="hover:bg-fondo">
            <Celda className="font-medium">{o.orden}<Chico>{o.plan ? `Plan ${o.plan}` : 'Sin plan'}</Chico></Celda>
            <Celda>{o.descripcion}<Chico>{[o.equipo, o.descripcionEquipo].filter(Boolean).join(' · ')}</Chico></Celda>
            <Celda>{SERVICIOS[o.servicio] || 'Sin asignar'}<Chico>{o.ubicacion}</Chico></Celda>
            <Celda>{TIPOS_CALIBRACION[o.calibracion] || 'Sin asignar'}{o.patron && <Chico>Patrón</Chico>}</Celda>
            <Celda>{fechaCorta(o.fechaPlan)}</Celda>
            <Celda>{fechaCorta(o.fechaReal)}{o.dias > 0 && <Chico>{plural(o.dias, 'día', 'días')} después</Chico>}</Celda>
            <Celda><Tono de={estadoDe(o)} /></Celda>
            <Celda><Tono de={estadoCertificado(o)} /></Celda>
            <Celda><Boton variante="chico" aria-label={`Abrir orden ${o.orden}`} onClick={() => abrir(o.orden)}>Abrir</Boton></Celda>
          </tr>
        ))}
      </Tabla>
    </Tarjeta>
    <Nota className="mt-2.5">{numero(lista.length)} de {plural(base.length, 'calibración', 'calibraciones')} del período</Nota>
  </>;
}

export default function Metrologia() {
  const [datos, setDatos] = useState(null);
  const [mensaje, setMensaje] = useState({ tipo: 'cargando', texto: 'Consultando los datos de SAP…' });
  const [abierta, setAbierta] = useState(null);

  const cargar = useCallback(async () => {
    const json = await pedir('/api/metrologia/consultar');
    setDatos({
      exigidas: json.data.filter(o => o.exigida),   // PLAN 01xx: las que exige el criterio
      otras: json.data.filter(o => !o.exigida),
      toleranciaDias: json.toleranciaDias,
      sinTablas: json.sinTablas
    });
  }, []);

  useEffect(() => {
    cargar().then(() => setMensaje({ texto: '' }))
      .catch(e => { console.error(e); setMensaje({ tipo: 'error', texto: e.message }); });
  }, [cargar]);

  const { exigidas, otras, toleranciaDias, sinTablas } = datos || VACIO;
  const fechas = useMemo(() => (exigidas.length ? exigidas : otras).map(o => o.fechaPlan), [exigidas, otras]);

  // Se abre en el último mes terminado: es el que ya se puede evaluar
  const inicial = useMemo(() => {
    const meses = [...new Set(fechas.filter(Boolean).map(f => f.slice(0, 7)))].sort().reverse();
    return meses.find(m => m < hoyLocal().slice(0, 7)) || meses.at(-1) || '';
  }, [fechas]);
  const fecha = useFiltroFecha(fechas, inicial);

  const lista = exigidas.filter(o => fecha.acepta(o.fechaPlan));
  const otrasDelPeriodo = otras.filter(o => fecha.acepta(o.fechaPlan));
  const r = evaluarMetrologia(lista);
  const orden = exigidas.find(o => o.orden === abierta);

  return (
    <Pagina titulo="Metrología" antetitulo="Criterio WCM mensual de mantenimiento preventivo"
      acciones={datos && <>
        <Lista aria-label="Mes" className="w-auto" value={fecha.mes} onChange={e => fecha.ponerMes(e.target.value)}
          opciones={[['', 'Todos los meses'], ...fecha.meses.map(m => [m, nombreMes(m)])]} />
        <CampoDia aria-label="Día" className="w-auto" valor={fecha.dia} alCambiar={fecha.ponerDia} />
        {fecha.dia && <Boton variante="texto" onClick={() => fecha.ponerDia('')}>Quitar día</Boton>}
      </>}>

      <Mensaje tipo="aviso">{sinTablas && 'Todavía no se pueden guardar certificados ni validaciones: falta ejecutar Backend/metrologia/tablas.sql en Neon.'}</Mensaje>
      <Mensaje tipo={mensaje.tipo}>{mensaje.texto}</Mensaje>

      {datos && <>
        <Resultado r={r} toleranciaDias={toleranciaDias} mesCompleto={Boolean(fecha.mes) && !fecha.dia} />
        <div className="mb-4 grid gap-4 xl:grid-cols-2"><Evidencias r={r} /><Servicios lista={lista} /></div>
        <Externas ordenes={exigidas} abrir={setAbierta} />
        <Calibraciones base={lista} hayOrdenes={exigidas.length > 0} abrir={setAbierta} />

        {otrasDelPeriodo.length > 0 && (
          <details className="mt-5 rounded-xl border border-borde bg-white p-5">
            <summary><span className="font-medium">Otras órdenes de metrología</span> <span className="text-[12.5px] text-suave">{plural(otrasDelPeriodo.length, 'orden no contada', 'órdenes no contadas')}</span></summary>
            <Nota className="my-3">Dicen METROLOGIA, pero no son de los planes PLAN 01 que exige el criterio. No cambian el puntaje.</Nota>
            <Tabla alto={420} columnas={[{ titulo: 'Orden' }, { titulo: 'Texto' }, { titulo: 'Planificada' }, { titulo: 'Estado' }]}>
              {otrasDelPeriodo.map(o => (
                <tr key={o.orden}><Celda className="font-medium">{o.orden}</Celda><Celda>{o.descripcion}</Celda><Celda>{fechaCorta(o.fechaPlan)}</Celda><Celda><Tono de={estadoDe(o)} /></Celda></tr>
              ))}
            </Tabla>
          </details>
        )}
      </>}

      {orden && <Registro key={orden.orden} orden={orden} sinTablas={sinTablas} recargar={cargar} alCerrar={() => setAbierta(null)}
        alGuardar={() => { setAbierta(null); setMensaje({ tipo: 'ok', texto: `Se guardó la calibración de la orden ${orden.orden}.` }); }} />}
    </Pagina>
  );
}
