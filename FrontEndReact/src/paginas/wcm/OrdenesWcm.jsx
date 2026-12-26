import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { descargarCsv } from '../../comun/descargar.js';
import { dinero, fechaCorta, normalizar, numero, plural, redondear, unicos } from '../../comun/formato.js';
import { Boton, Campo, Celda, Chico, Entrada, Kpi, Lista, Mensaje, Nota, Pagina, Paginador, paginar, Pildora, Segmentos, Tabla, Tarjeta } from '../../comun/ui.jsx';
import { agregarAMuestra, quitarDeMuestra } from './almacen.js';
import { CRITERIOS, resultadoRevision } from './calculos.js';
import { AvisoTablas, ElegirPeriodo, MARCAS, Resultado, RESULTADOS, UltimaCarga, usePeriodoWcm } from './comun.jsx';

const POR_PAGINA = 25;
const SIN_FILTROS = { tipo: 'preventivo', linea: '', puesto: '', estado: '', tiempo: '', costo: '', revision: '', buscar: '' };

const TIEMPOS = {
  sin: ['Sin horas notificadas', h => !h],
  corta: ['Menos de 2 h', h => h > 0 && h < 2],
  media: ['De 2 a 8 h', h => h >= 2 && h <= 8],
  larga: ['Más de 8 h', h => h > 8]
};
const COSTOS = {
  igual: ['Sin diferencia', d => Math.abs(d) < 0.01],
  registrado: ['IW39 mayor que el calculado', d => d <= -0.01],
  calculado: ['Calculado mayor que IW39', d => d >= 0.01]
};
const REVISIONES = {
  muestra: e => e !== 'fuera',
  pendiente: e => e === 'pendiente',
  revisada: e => e === 'cumple' || e === 'no'
};
const opciones = grupo => Object.entries(grupo).map(([valor, [texto]]) => [valor, texto]);

const COLUMNAS = [{ titulo: 'Muestra' }, { titulo: 'Orden' }, { titulo: 'Equipo · línea' }, { titulo: 'Estado' }, { titulo: 'Fecha plan' }, { titulo: 'Horas', num: true },
  { titulo: 'Costo IW39', num: true }, { titulo: 'Costo calculado', num: true }, { titulo: 'SAP sugiere' }, { titulo: 'Revisión' }];

const diferencia = f => redondear(f.materiales.costo - (f.orden.costoReal || 0));

function filtrarFilas(filas, revisiones, v) {
  const buscar = normalizar(v.buscar);
  return filas.filter(f => {
    const o = f.orden;
    return (!v.tipo || (v.tipo === 'autonomo') === f.autonoma)
      && (!v.linea || f.linea === v.linea)
      && (!v.estado || o.estadoOrden === v.estado)
      && (!v.puesto || o.responsable === v.puesto)
      && (!v.tiempo || TIEMPOS[v.tiempo][1](f.notif.horas))
      && (!v.costo || COSTOS[v.costo][1](diferencia(f)))
      && (!v.revision || REVISIONES[v.revision](resultadoRevision(revisiones.get(o.orden)).estado))
      && (!buscar || normalizar([o.orden, o.descripcion, o.descripcionEquipo, o.equipo, f.linea, f.posicion?.ubicacion_tecnica].join(' ')).includes(buscar));
  });
}

function exportar(vista, revisiones, periodo) {
  const titulos = ['Orden', 'Descripción', 'Equipo', 'Línea', 'Puesto', 'Estado', 'Fecha plan', 'Ejecución', 'Días de diferencia', 'Horas',
    'Costo plan IW39', 'Costo real IW39', 'Costo calculado', 'Revisión', 'Revisado por', 'Acción de mejora', ...CRITERIOS.flatMap(c => [`${c.nombre}: marca`, `${c.nombre}: SAP`])];
  descargarCsv(`wcm_preventivo_${periodo.archivo}.csv`, titulos, vista.map(f => {
    const o = f.orden;
    const r = revisiones.get(o.orden);
    return [o.orden, o.descripcion, o.descripcionEquipo, f.linea, o.responsable, o.estadoOrden, fechaCorta(o.fechaPlanilla), fechaCorta(f.fin), f.dias, f.notif.horas,
      o.costoPlan, o.costoReal, f.materiales.costo, RESULTADOS[resultadoRevision(r).estado].texto, r?.revisor, r?.accionMejora,
      ...CRITERIOS.flatMap(c => [MARCAS[r?.marcas[c.id]], f.criterios[c.id].texto])];
  }));
}

// Mezcla la lista y toma las primeras
function alAzar(lista, cantidad) {
  const libres = [...lista];
  for (let i = libres.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [libres[i], libres[j]] = [libres[j], libres[i]];
  }
  return libres.slice(0, cantidad);
}

function Fila({ f, revision, ocupada, bloqueada, alMarcar }) {
  const o = f.orden;
  const r = resultadoRevision(revision);
  const cuantas = tipo => Object.values(f.criterios).filter(c => c.sugerencia === tipo).length;
  const dif = diferencia(f);
  return (
    <tr className="hover:bg-fondo">
      <Celda><input type="checkbox" className="size-4.5 accent-azul" checked={ocupada ? !revision : Boolean(revision)} disabled={bloqueada}
        onChange={() => alMarcar(o, revision)} aria-label={`Incluir la orden ${o.orden} en la muestra`} /></Celda>
      <Celda><Link className="text-azul hover:underline" to={`/wcm/ordenes/${o.orden}`}>{o.orden}</Link><Chico>{o.responsable}</Chico></Celda>
      <Celda>{o.descripcionEquipo || o.equipo}<Chico>{f.linea}</Chico><Chico>{o.descripcion}</Chico></Celda>
      <Celda><Pildora>{o.estadoOrden.replace('ORDEN ', '')}</Pildora></Celda>
      <Celda className="whitespace-nowrap">{fechaCorta(o.fechaPlanilla)}<Chico>Ejec. {fechaCorta(f.fin)}</Chico></Celda>
      <Celda num>{f.notif.horas ? numero(f.notif.horas, 1) : '—'}</Celda>
      <Celda num>{numero(o.costoReal, 2)}</Celda>
      <Celda num>{numero(f.materiales.costo, 2)}<Chico className={dif > 0 ? 'text-rojo' : ''}>{dif > 0 ? '+' : ''}{numero(dif, 2)}</Chico>
        {f.salidas === 'sinSalidas' && <Chico>Sin salidas de almacén</Chico>}</Celda>
      <Celda className="whitespace-nowrap"><span className="text-verde">{cuantas('cumple')} cumplen</span><Chico className="text-rojo">{cuantas('no')} no cumplen</Chico>
        {cuantas('na') > 0 && <Chico>{cuantas('na')} no aplican</Chico>}<Chico>{cuantas('revisar')} por comprobar</Chico></Celda>
      <Celda><Resultado estado={r.estado} />{r.estado === 'pendiente' && <Chico className="mt-1">{r.marcadas} de {CRITERIOS.length} marcadas</Chico>}</Celda>
    </tr>
  );
}

export default function OrdenesWcm() {
  const wcm = usePeriodoWcm();
  const { datos, cargando, mensaje, setMensaje } = wcm;
  const [parametros] = useSearchParams();
  const [filtros, setFiltros] = useState({ ...SIN_FILTROS, linea: parametros.get('linea') || '' });
  const [pagina, setPagina] = useState(1);
  const [cantidad, setCantidad] = useState('10');
  const [guardando, setGuardando] = useState(null);   // número de orden, o 'azar'

  const filas = datos?.filas || [];
  const revisiones = useMemo(() => new Map(datos?.revisiones.map(r => [r.orden, r])), [datos]);

  // Un valor que no existe en el período elegido no filtra
  const valores = { linea: unicos(filas.map(f => f.linea)), estado: unicos(filas.map(f => f.orden.estadoOrden)), puesto: unicos(filas.map(f => f.orden.responsable)) };
  const vigentes = { ...filtros };
  for (const [campo, lista] of Object.entries(valores)) if (!lista.includes(vigentes[campo])) vigentes[campo] = '';

  const vista = filtrarFilas(filas, revisiones, vigentes);
  const hoja = paginar(vista, pagina, POR_PAGINA);
  const libres = vista.filter(f => !revisiones.has(f.orden.orden)).map(f => f.orden);

  const poner = (campo, valor) => { setFiltros({ ...filtros, [campo]: valor }); setPagina(1); };
  const campo = nombre => ({ value: vigentes[nombre], onChange: e => poner(nombre, e.target.value) });

  const suma = dato => redondear(vista.reduce((s, f) => s + (dato(f) || 0), 0));
  const registrado = suma(f => f.orden.costoReal);
  const calculado = suma(f => f.materiales.costo);

  async function cambiarMuestra(clave, accion, texto = '') {
    setGuardando(clave);
    try {
      await accion();
      await wcm.refrescarRevisiones();
      setMensaje({ texto });
    } catch (e) {
      console.error(e);
      setMensaje({ tipo: 'error', texto: e.message });
    }
    setGuardando(null);
  }

  function marcar(orden, revision) {
    if (!revision) return cambiarMuestra(orden.orden, () => agregarAMuestra([orden]));
    const conTrabajo = Object.keys(revision.marcas).length || revision.evidencias.length || revision.accionMejora;
    if (conTrabajo && !confirm(`La orden ${orden.orden} ya tiene marcas o evidencias. Si la quita de la muestra se borran. ¿Quitarla?`)) return;
    cambiarMuestra(orden.orden, () => quitarDeMuestra(orden.orden));
  }

  function elegirAlAzar(e) {
    e.preventDefault();
    const elegidas = alAzar(libres, Number(cantidad));
    cambiarMuestra('azar', () => agregarAMuestra(elegidas), `Se agregaron ${plural(elegidas.length, 'orden', 'órdenes')} a la muestra.`);
  }

  return (
    <Pagina titulo="Órdenes por verificar"
      antetitulo={datos ? `${datos.periodo.nombre} · ${plural(revisiones.size, 'orden en la muestra', 'órdenes en la muestra')}` : 'WCM Preventivo'}
      acciones={<>
        <ElegirPeriodo wcm={wcm} />
        <Boton variante="linea" disabled={cargando} onClick={wcm.actualizar}>Actualizar datos</Boton>
        <Boton variante="linea" disabled={!vista.length} onClick={() => exportar(vista, revisiones, datos.periodo)}>Exportar a Excel</Boton>
      </>}>
      {wcm.sinTablas && <AvisoTablas />}
      <Mensaje tipo={mensaje.tipo}>{mensaje.texto}</Mensaje>

      {datos && <div className={cargando ? 'opacity-60' : undefined}>
        <Tarjeta className="mb-4">
          <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
            <Campo etiqueta="Tipo de mantenimiento">{id => <Lista id={id} {...campo('tipo')} opciones={[['preventivo', 'Preventivo'], ['autonomo', 'Autónomo'], ['', 'Todos']]} />}</Campo>
            <Campo etiqueta="Línea o área">{id => <Lista id={id} {...campo('linea')} opciones={[['', 'Todas las líneas'], ...valores.linea]} />}</Campo>
            <Campo etiqueta="Puesto de trabajo">{id => <Lista id={id} {...campo('puesto')} opciones={[['', 'Todos los puestos'], ...valores.puesto]} />}</Campo>
            <Campo etiqueta="Estado de la orden">{id => <Lista id={id} {...campo('estado')} opciones={[['', 'Todos los estados'], ...valores.estado]} />}</Campo>
            <Campo etiqueta="Tiempo del trabajo">{id => <Lista id={id} {...campo('tiempo')} opciones={[['', 'Cualquier duración'], ...opciones(TIEMPOS)]} />}</Campo>
            <Campo etiqueta="Diferencia de costo">{id => <Lista id={id} {...campo('costo')} opciones={[['', 'Todas'], ...opciones(COSTOS)]} />}</Campo>
          </div>
          <div className="mt-3.5 flex flex-wrap items-center gap-2.5">
            <Entrada type="search" className="flex-[1_1_260px]" aria-label="Buscar orden" placeholder="Buscar orden, equipo o ubicación técnica" {...campo('buscar')} />
            <Segmentos nombre="revision" etiqueta="Revisión" valor={filtros.revision} alCambiar={v => poner('revision', v)}
              opciones={[['', 'Todas'], ['muestra', 'En la muestra'], ['pendiente', 'Pendientes'], ['revisada', 'Revisadas']]} className="overflow-x-auto" />
            <Boton variante="texto" onClick={() => { setFiltros(SIN_FILTROS); setPagina(1); }}>Limpiar filtros</Boton>
          </div>
          <form onSubmit={elegirAlAzar} className="mt-3.5 flex flex-wrap items-center gap-2.5 border-t border-borde pt-3.5 text-suave">
            <label htmlFor="cantidadAzar">Marque órdenes en la tabla o elija al azar entre las filtradas:</label>
            <span className="w-22"><Entrada id="cantidadAzar" type="number" required min="1" max="500" step="1" value={cantidad} onChange={e => setCantidad(e.target.value)} /></span>
            <Boton type="submit" variante="linea" disabled={!libres.length || guardando !== null || cargando}>Agregar al azar</Boton>
          </form>
        </Tarjeta>

        <section aria-label="Totales" className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
          <Kpi compacto nombre="Horas de trabajo" valor={`${numero(suma(f => f.notif.horas), 1)} h`} />
          <Kpi compacto nombre="Costo real IW39" valor={dinero(registrado)} />
          <Kpi compacto nombre="Costo calculado de materiales" valor={dinero(calculado)} />
          <Kpi compacto nombre="Diferencia" valor={dinero(redondear(calculado - registrado))} nota="IW39 incluye mano de obra y servicios" />
        </section>

        <Tarjeta sinRelleno className="overflow-hidden">
          <Tabla columnas={COLUMNAS} minimo={1060} vacia="Ninguna orden coincide con los filtros.">
            {hoja.visibles.map(f => <Fila key={f.orden.orden} f={f} revision={revisiones.get(f.orden.orden)} alMarcar={marcar}
              ocupada={guardando === f.orden.orden} bloqueada={guardando !== null || cargando} />)}
          </Tabla>
        </Tarjeta>
        <div className="mt-3 mb-3 flex flex-wrap items-center justify-between gap-2">
          <Nota>{numero(vista.length)} de {numero(filas.length)} órdenes</Nota>
          <Paginador pagina={hoja.pagina} paginas={hoja.paginas} alCambiar={setPagina} />
          <Nota>Costo calculado = cantidad neta MB51 (261 − 262) × precio MM60 ÷ cantidad base.</Nota>
        </div>
        <UltimaCarga fecha={datos.actualizado} />
      </div>}
    </Pagina>
  );
}
