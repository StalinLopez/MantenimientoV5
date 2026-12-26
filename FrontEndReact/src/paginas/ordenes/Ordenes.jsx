import { memo, useMemo, useState } from 'react';
import { pedir } from '../../comun/api.js';
import { descargarExcel } from '../../comun/descargar.js';
import { CamposFecha, useFiltroFecha } from '../../comun/filtroFecha.jsx';
import { dinero, fechaCorta, fechaHora, nombreMes, numero, plural, promedio, unicos } from '../../comun/formato.js';
import { Barras, COLORES, Dona } from '../../comun/Grafico.jsx';
import { Boton, Campo, Celda, Entrada, Kpi, Lista, Mensaje, Nota, Pagina, Paginador, paginar, Pildora, Tabla, Tarjeta } from '../../comun/ui.jsx';
import { useRefresco } from '../../comun/useRefresco.js';
import Actividades from './Actividades.jsx';

const POR_PAGINA = 100;
const SIN_ORDENES = [];
const SIN_FILTROS = { estado: '', tiempo: '', responsable: '', buscar: '' };

const ESTADOS = {
  'ORDEN CERRADA': { color: COLORES.verde, tono: 'ok' },
  'ORDEN NOTIFICADA': { color: COLORES.azul, tono: 'info' },
  'ORDEN ABIERTA': { color: COLORES.rojo, tono: 'bajo' },
  'DENTRO DE TIEMPO': { color: COLORES.verde, tono: 'ok' },
  'FUERA DE TIEMPO': { color: COLORES.rojo, tono: 'bajo' },
  VENCIDA: { color: COLORES.vino, tono: 'bajo' },
  'POR NOTIFICAR': { color: COLORES.naranja, tono: 'medio' },
  REVISAR: { color: COLORES.gris }
};

const COLUMNAS = [
  { titulo: 'Fecha planificada SAP' }, { titulo: 'Estado Orden' }, { titulo: 'Estado Tiempo' }, { titulo: 'Orden' }, { titulo: 'Status SAP' },
  { titulo: 'Total Costes Plan', num: true }, { titulo: 'Costes Totales Reales', num: true }, { titulo: 'Fecha Contab. IW47' },
  { titulo: 'Texto Notificación IW47' }, { titulo: 'Días Notificación', num: true }
];

const EXCEL = [
  ['Fecha planificada SAP', 'fechaPlanilla'], ['Estado orden', 'estadoOrden'], ['Estado tiempo', 'estadoTiempo'], ['Orden', 'orden'],
  ['Status SAP', 'statusSAP'], ['Costo plan', 'costoPlan'], ['Costo real', 'costoReal'], ['Fecha contab.', 'fechaContab'],
  ['Texto notificación', 'textoNotificacion'], ['Días', 'dias'], ['Responsable', 'responsable'], ['Equipo', 'equipo']
];

const promedioDias = lista => promedio(lista.map(o => o.dias).filter(d => Number.isFinite(d) && d >= 0));

const Estado = ({ valor }) => <Pildora tono={ESTADOS[valor]?.tono}>{valor}</Pildora>;

const contar = (lista, campo) => [...Map.groupBy(lista, campo)].map(([texto, x]) => [texto, x.length, ESTADOS[texto]?.color || COLORES.gris]);

const Graficos = memo(function Graficos({ lista }) {
  const grupos = campo => [...Map.groupBy(lista, campo)];
  const conPromedio = pares => pares.map(([k, x]) => [k, promedioDias(x)]).filter(p => p[1] !== null);
  const responsables = grupos(o => o.responsable).sort((a, b) => b[1].length - a[1].length);
  const diasResponsable = conPromedio(responsables).sort((a, b) => b[1] - a[1]);
  const meses = grupos(o => o.fechaPlanilla.slice(0, 7)).sort((a, b) => a[0].localeCompare(b[0]));
  const diasMes = conPromedio(meses);
  const mes = m => m ? `${nombreMes(m).slice(0, 3)} ${m.slice(2, 4)}` : 'Sin fecha';
  const serie = (nombre, pares, color = COLORES.azul) => [{ nombre, datos: pares.map(p => p[1]), color }];

  return (
    <div className="mb-4 grid gap-4 md:grid-cols-2">
      <Tarjeta titulo="Estado de Orden"><Dona etiqueta="Estado de orden" pares={contar(lista, o => o.estadoOrden)} /></Tarjeta>
      <Tarjeta titulo="Estado de Tiempo"><Dona etiqueta="Estado de tiempo" pares={contar(lista, o => o.estadoTiempo)} /></Tarjeta>
      <Tarjeta titulo="Órdenes por Responsable">
        <Barras horizontal alto={300} etiqueta="Órdenes por responsable" textos={responsables.map(r => r[0])} series={serie('Órdenes', responsables.map(([k, x]) => [k, x.length]))} />
      </Tarjeta>
      <Tarjeta titulo="Promedio de Días por Responsable">
        <Barras horizontal alto={300} decimales={1} etiqueta="Promedio de días por responsable" textos={diasResponsable.map(r => r[0])} series={serie('Días', diasResponsable, COLORES.naranja)} />
      </Tarjeta>
      <Tarjeta titulo="Órdenes por Mes">
        <Barras etiqueta="Órdenes por mes" textos={meses.map(m => mes(m[0]))} series={serie('Órdenes', meses.map(([k, x]) => [k, x.length]))} />
      </Tarjeta>
      <Tarjeta titulo="Promedio de Días por Mes">
        <Barras decimales={1} etiqueta="Promedio de días por mes" textos={diasMes.map(m => mes(m[0]))} series={serie('Días', diasMes, COLORES.naranja)} />
      </Tarjeta>
    </div>
  );
});

export default function Ordenes() {
  const { datos, error, cargando, actualizar } = useRefresco(() => pedir('/api/ordenes/consultar'));
  const ordenes = datos?.data || SIN_ORDENES;
  const [filtros, setFiltros] = useState(SIN_FILTROS);
  const [pagina, setPagina] = useState(1);
  const [abierta, setAbierta] = useState(null);
  const [descarga, setDescarga] = useState({ ocupada: false, error: '' });
  const fecha = useFiltroFecha(useMemo(() => ordenes.map(o => o.fechaPlanilla), [ordenes]));

  const valores = useMemo(() => ({
    estados: unicos(ordenes.map(o => o.estadoOrden)),
    tiempos: unicos(ordenes.map(o => o.estadoTiempo)),
    responsables: unicos(ordenes.map(o => o.responsable))
  }), [ordenes]);

  const { mes, dia } = fecha;
  const lista = useMemo(() => {
    const buscar = filtros.buscar.trim().toLowerCase();
    return ordenes.filter(o =>
      fecha.acepta(o.fechaPlanilla)
      && (!filtros.estado || o.estadoOrden === filtros.estado)
      && (!filtros.tiempo || o.estadoTiempo === filtros.tiempo)
      && (!filtros.responsable || o.responsable === filtros.responsable)
      && (!buscar || [o.orden, o.equipo, o.descripcionEquipo, o.descripcion, o.responsable].some(v => String(v || '').toLowerCase().includes(buscar))));
  }, [ordenes, filtros, mes, dia]);

  const cambiar = campo => e => { setFiltros({ ...filtros, [campo]: e.target.value }); setPagina(1); };
  const cerradas = lista.filter(o => o.estadoOrden === 'ORDEN CERRADA').length;
  const hoja = paginar(lista, pagina, POR_PAGINA);

  async function descargar() {
    setDescarga({ ocupada: true, error: '' });
    try {
      await descargarExcel('Ordenes_SAP.xlsx', 'Ordenes', EXCEL.map(c => c[0]), lista.map(o => EXCEL.map(c => o[c[1]])));
      setDescarga({ ocupada: false, error: '' });
    } catch (e) {
      console.error(e);
      setDescarga({ ocupada: false, error: 'No se pudo crear el archivo de Excel.' });
    }
  }

  return (
    <Pagina titulo="Control de Órdenes de Trabajo SAP" antetitulo="Gestión de órdenes de trabajo, estado SAP y notificaciones"
      acciones={<>
        <Nota>Consultado: <strong>{fechaHora(datos?.lastUpdate)}</strong></Nota>
        <Boton disabled={cargando} onClick={actualizar}>Actualizar ahora</Boton>
      </>}>

      <Mensaje tipo="error">{error && `${error}${datos ? ' Se muestran los datos anteriores.' : ''}`}</Mensaje>
      <Mensaje tipo="cargando">{!datos && !error && 'Consultando las órdenes de SAP…'}</Mensaje>

      <Tarjeta className="mb-4">
        <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-5">
          <CamposFecha filtro={fecha} etiquetaDia="Día planificado" />
          <Campo etiqueta="Estado de Orden">{id => <Lista id={id} value={filtros.estado} onChange={cambiar('estado')} opciones={[['', 'Todos'], ...valores.estados]} />}</Campo>
          <Campo etiqueta="Estado de Tiempo">{id => <Lista id={id} value={filtros.tiempo} onChange={cambiar('tiempo')} opciones={[['', 'Todos'], ...valores.tiempos]} />}</Campo>
          <Campo etiqueta="Responsable">{id => <Lista id={id} value={filtros.responsable} onChange={cambiar('responsable')} opciones={[['', 'Todos'], ...valores.responsables]} />}</Campo>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <Boton variante="texto" onClick={() => { setFiltros(SIN_FILTROS); fecha.limpiar(); setPagina(1); }}>Limpiar filtros</Boton>
          {datos && <Nota>IW39: {plural(numero(ordenes.length), 'orden', 'órdenes')} · IW47: {numero(datos.coincidenciasIW47)} con notificación</Nota>}
        </div>
      </Tarjeta>

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
        <Kpi nombre="Órdenes Totales" valor={numero(lista.length)} />
        <Kpi nombre="Órdenes Cerradas" valor={numero(cerradas)} />
        <Kpi nombre="Órdenes Abiertas" valor={numero(lista.filter(o => o.estadoOrden === 'ORDEN ABIERTA').length)} />
        <Kpi nombre="% Cierre" valor={lista.length ? `${numero(cerradas / lista.length * 100, 1)} %` : '—'} />
        <Kpi nombre="Promedio Días Notificación" valor={numero(promedioDias(lista), 2)} />
      </div>

      <Graficos lista={lista} />

      <Mensaje tipo="error">{descarga.error}</Mensaje>
      <Tarjeta titulo="Órdenes planificadas y estado SAP" nota={plural(numero(lista.length), 'registro', 'registros')} sinRelleno className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 px-5 pb-4">
          <Entrada type="search" className="sm:w-80" aria-label="Buscar" placeholder="Buscar orden, equipo, responsable…" value={filtros.buscar} onChange={cambiar('buscar')} />
          <Boton variante="linea" disabled={descarga.ocupada || !lista.length} onClick={descargar}>{descarga.ocupada ? 'Creando Excel…' : 'Descargar detalle'}</Boton>
        </div>
        <Tabla columnas={COLUMNAS} minimo={1450} alto={620} vacia="No hay órdenes con estos filtros.">
          {hoja.visibles.map(o => (
            <tr key={o.orden} className="hover:bg-fondo">
              <Celda>{fechaCorta(o.fechaPlanilla)}</Celda>
              <Celda><Estado valor={o.estadoOrden} /></Celda>
              <Celda><Estado valor={o.estadoTiempo} /></Celda>
              <Celda><button type="button" title="Ver las actividades de la orden" className="font-semibold text-azul underline" onClick={() => setAbierta(o)}>{o.orden}</button></Celda>
              <Celda>{o.statusSAP}</Celda>
              <Celda num>{dinero(o.costoPlan)}</Celda>
              <Celda num>{dinero(o.costoReal)}</Celda>
              <Celda>{fechaCorta(o.fechaContab)}</Celda>
              <Celda>{o.textoNotificacion}</Celda>
              <Celda num>{o.dias ?? '—'}</Celda>
            </tr>
          ))}
        </Tabla>
        <div className="flex justify-end border-t border-borde p-3"><Paginador pagina={hoja.pagina} paginas={hoja.paginas} alCambiar={setPagina} /></div>
      </Tarjeta>

      {abierta && <Actividades orden={abierta} alCerrar={() => setAbierta(null)} />}
    </Pagina>
  );
}
