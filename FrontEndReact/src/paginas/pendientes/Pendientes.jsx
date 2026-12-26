import { useCallback, useEffect, useMemo, useState } from 'react';
import { borrar, pedir } from '../../comun/api.js';
import { descargarCsv } from '../../comun/descargar.js';
import { CamposFecha, useFiltroFecha } from '../../comun/filtroFecha.jsx';
import { dinero, fechaCorta, numero, plural, unicos } from '../../comun/formato.js';
import { Boton, Campo, Celda, Entrada, Kpi, Lista, Mensaje, Pagina, Paginador, paginar, Pildora, Tabla, Tarjeta, Ventana } from '../../comun/ui.jsx';
import Formulario, { ESTADOS, PRIORIDADES } from './Formulario.jsx';

const POR_PAGINA = 10;
const SIN_FILTROS = { buscar: '', area: '', solicitante: '', estado: '', prioridad: '' };

const TONOS = { MEDIA: 'info', ALTA: 'medio', CRITICA: 'bajo', PENDIENTE: 'medio', 'EN PROCESO': 'info', COMPLETADO: 'ok' };
const Estado = ({ valor }) => <Pildora tono={TONOS[valor]}>{valor.charAt(0) + valor.slice(1).toLowerCase()}</Pildora>;

const COLUMNAS = [
  { titulo: 'ID', orden: 'id' }, { titulo: 'Área' }, { titulo: 'Solicitante' }, { titulo: 'Descripción' },
  { titulo: 'Costo aprox.', orden: 'costo', num: true }, { titulo: 'Prioridad' }, { titulo: 'Estado' },
  { titulo: 'Fecha de creación', orden: 'fechaCreacion' }, { titulo: 'Acciones' }
];

function comparar(a, b, { clave, sentido }) {
  const [x, y] = [a[clave], b[clave]];
  if (x == null || y == null) return (x == null) - (y == null);   // sin dato, al final
  return (x < y ? -1 : x > y ? 1 : 0) * sentido;
}

export default function Pendientes() {
  const [datos, setDatos] = useState([]);
  const [mensaje, setMensaje] = useState({ tipo: 'cargando', texto: 'Consultando los pendientes…' });
  const [filtros, setFiltros] = useState(SIN_FILTROS);
  const [orden, setOrden] = useState({ clave: 'fechaCreacion', sentido: -1 });
  const [pagina, setPagina] = useState(1);
  const [ventana, setVentana] = useState(null);   // { tipo: 'ver' | 'editar' | 'nuevo', pendiente }
  const [borrando, setBorrando] = useState(null);

  const cargar = useCallback(async texto => {
    try {
      setDatos((await pedir('/api/pendientes')).data);
      setMensaje({ texto });
    } catch (e) {
      setMensaje({ tipo: 'error', texto: e.message });
    }
  }, []);
  useEffect(() => { cargar(''); }, [cargar]);

  const dia = d => (d.fechaCreacion || '').slice(0, 10);
  const fecha = useFiltroFecha(useMemo(() => datos.map(dia), [datos]));

  const buscar = filtros.buscar.trim().toLowerCase();
  const lista = datos.filter(d =>
    fecha.acepta(dia(d))
    && (!buscar || String(d.id).includes(buscar.replace('#', '')) || d.descripcion.toLowerCase().includes(buscar))
    && (!filtros.area || d.area_trabajo === filtros.area)
    && (!filtros.solicitante || d.solicitante === filtros.solicitante)
    && (!filtros.estado || d.estado === filtros.estado)
    && (!filtros.prioridad || d.prioridad === filtros.prioridad)
  ).sort((a, b) => comparar(a, b, orden));

  const hoja = paginar(lista, pagina, POR_PAGINA);
  const cambiar = campo => e => { setFiltros({ ...filtros, [campo]: e.target.value }); setPagina(1); };
  const contar = estado => numero(datos.filter(d => d.estado === estado).length);

  async function eliminar(d) {
    if (!confirm(`¿Desea eliminar el pendiente #${d.id}?`)) return;
    setBorrando(d.id);
    try {
      await borrar(`/api/pendientes/${d.id}`);
      await cargar(`Se eliminó el pendiente #${d.id}.`);
    } catch (e) {
      setMensaje({ tipo: 'error', texto: e.message });
    }
    setBorrando(null);
  }

  return (
    <Pagina titulo="Gestión de pendientes" antetitulo="Estado, prioridades y costos de cada área"
      acciones={<>
        <Boton variante="linea" disabled={!lista.length} onClick={() => descargarCsv('pendientes.csv',
          ['ID', 'Área', 'Solicitante', 'Descripción', 'Costo', 'Prioridad', 'Estado', 'Fecha de creación'],
          lista.map(d => [d.id, d.area_trabajo, d.solicitante, d.descripcion, d.costo, d.prioridad, d.estado, dia(d)]))}>Exportar CSV</Boton>
        <Boton onClick={() => setVentana({ tipo: 'nuevo' })}>Nuevo pendiente</Boton>
      </>}>

      <Mensaje tipo={mensaje.tipo}>{mensaje.texto}</Mensaje>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi nombre="Total de registros" valor={numero(datos.length)} />
        <Kpi nombre="Pendientes" valor={contar('PENDIENTE')} />
        <Kpi nombre="En proceso" valor={contar('EN PROCESO')} />
        <Kpi nombre="Completados" valor={contar('COMPLETADO')} />
      </div>

      <Tarjeta className="mb-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Campo etiqueta="Buscar registro">{id => <Entrada id={id} type="search" placeholder="Buscar por ID o descripción" value={filtros.buscar} onChange={cambiar('buscar')} />}</Campo>
          <Campo etiqueta="Área">{id => <Lista id={id} value={filtros.area} onChange={cambiar('area')} opciones={[['', 'Todas las áreas'], ...unicos(datos.map(d => d.area_trabajo))]} />}</Campo>
          <Campo etiqueta="Solicitante">{id => <Lista id={id} value={filtros.solicitante} onChange={cambiar('solicitante')} opciones={[['', 'Todos los solicitantes'], ...unicos(datos.map(d => d.solicitante))]} />}</Campo>
          <Campo etiqueta="Estado">{id => <Lista id={id} value={filtros.estado} onChange={cambiar('estado')} opciones={[['', 'Todos los estados'], ...ESTADOS]} />}</Campo>
          <Campo etiqueta="Prioridad">{id => <Lista id={id} value={filtros.prioridad} onChange={cambiar('prioridad')} opciones={[['', 'Todas las prioridades'], ...PRIORIDADES]} />}</Campo>
          <CamposFecha filtro={fecha} etiquetaDia="Día de creación" />
        </div>
        <Boton variante="texto" className="mt-2" onClick={() => { setFiltros(SIN_FILTROS); fecha.limpiar(); setPagina(1); }}>Limpiar filtros</Boton>
      </Tarjeta>

      <Tarjeta titulo="Registros de pendientes" nota={plural(lista.length, 'registro', 'registros')} sinRelleno className="overflow-hidden">
        <Tabla columnas={COLUMNAS} minimo={950} vacia="No hay registros con esos filtros." orden={orden}
          alOrdenar={clave => setOrden({ clave, sentido: orden.clave === clave ? -orden.sentido : 1 })}>
          {hoja.visibles.map(d => (
            <tr key={d.id} className="hover:bg-fondo">
              <Celda className="font-semibold text-azul">#{d.id}</Celda>
              <Celda>{d.area_trabajo}</Celda>
              <Celda>{d.solicitante}</Celda>
              <Celda>{d.descripcion}</Celda>
              <Celda num>{dinero(d.costo)}</Celda>
              <Celda><Estado valor={d.prioridad} /></Celda>
              <Celda><Estado valor={d.estado} /></Celda>
              <Celda>{fechaCorta(d.fechaCreacion)}</Celda>
              <Celda className="py-1! whitespace-nowrap">
                <Boton variante="texto" aria-label={`Ver el pendiente ${d.id}`} onClick={() => setVentana({ tipo: 'ver', pendiente: d })}>Ver</Boton>
                <Boton variante="texto" aria-label={`Modificar el pendiente ${d.id}`} onClick={() => setVentana({ tipo: 'editar', pendiente: d })}>Modificar</Boton>
                <Boton variante="peligro" aria-label={`Eliminar el pendiente ${d.id}`} disabled={borrando === d.id} onClick={() => eliminar(d)}>Eliminar</Boton>
              </Celda>
            </tr>
          ))}
        </Tabla>
        <div className="flex justify-end border-t border-borde p-3"><Paginador pagina={hoja.pagina} paginas={hoja.paginas} alCambiar={setPagina} /></div>
      </Tarjeta>

      {ventana?.tipo === 'ver' && <Detalle d={ventana.pendiente} alCerrar={() => setVentana(null)} />}
      {(ventana?.tipo === 'editar' || ventana?.tipo === 'nuevo') && (
        <Formulario pendiente={ventana.pendiente} alCerrar={() => setVentana(null)}
          alGuardar={texto => { setVentana(null); cargar(texto); }} />
      )}
    </Pagina>
  );
}

function Detalle({ d, alCerrar }) {
  const datos = [['Área', d.area_trabajo], ['Solicitante', d.solicitante], ['Descripción', d.descripcion], ['Costo aprox.', dinero(d.costo)],
    ['Prioridad', <Estado valor={d.prioridad} />], ['Estado', <Estado valor={d.estado} />], ['Creación', fechaCorta(d.fechaCreacion)]];
  return (
    <Ventana titulo={`Pendiente #${d.id}`} ancho="max-w-md" alCerrar={alCerrar}>
      <dl className="grid grid-cols-[120px_1fr] gap-2">
        {datos.map(([nombre, valor]) => [<dt key={nombre} className="text-suave">{nombre}</dt>, <dd key={`${nombre}-valor`} className="font-medium wrap-anywhere">{valor}</dd>])}
      </dl>
    </Ventana>
  );
}
