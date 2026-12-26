import { useCallback, useEffect, useState } from 'react';
import { borrarCache, pedirConCache, traerTabla } from '../../comun/api.js';
import { fechaHora, numero, unicos } from '../../comun/formato.js';
import { Boton, Campo, Celda, Chico, Entrada, Mensaje, Nota, Pagina, Pildora, Tabla, Tarjeta } from '../../comun/ui.jsx';
import { guardarParametros, leerParametros } from './almacen.js';
import { AvisoTablas } from './comun.jsx';

const FUENTES = [
  { codigo: 'IW39', contenido: 'Órdenes preventivas', ruta: '/api/ordenes/consultar?preventivo=1' },
  { codigo: 'IW47', contenido: 'Notificaciones', ruta: '/api/iw47/consultar?limite=1' },
  { codigo: 'IW49N', contenido: 'Actividades y horas planificadas', ruta: '/api/iw49n/resumen' },
  { codigo: 'MB51', contenido: 'Consumo de materiales 261/262', ruta: '/api/mb51/consultar?limite=1' },
  { codigo: 'MM60', contenido: 'Precios de materiales', ruta: '/api/mm60/consultar?limite=1' },
  { codigo: 'IP18', contenido: 'Posiciones y frecuencia del plan', ruta: '/api/ip18/consultar?limite=1' },
  { codigo: 'IA09', contenido: 'Hojas de ruta (solo cabecera)', ruta: '/api/ia09/consultar?limite=1' }
];

async function consultarFuente(fuente) {
  try {
    const json = await pedirConCache(fuente.ruta);
    // La API de órdenes devuelve la hora de la consulta, no la de la carga
    return { ...fuente, filas: json.total ?? json.cantidadOrdenes, fecha: json.total == null ? null : json.lastUpdate };
  } catch (e) {
    return { ...fuente, error: e.message };
  }
}

function Fuentes() {
  const [fuentes, setFuentes] = useState(null);
  useEffect(() => {
    let vigente = true;
    Promise.all(FUENTES.map(consultarFuente)).then(f => { if (vigente) setFuentes(f); });
    return () => { vigente = false; };
  }, []);

  return (
    <Tarjeta titulo="Datos de SAP">
      <Tabla vacia="Consultando los datos de SAP…"
        columnas={[{ titulo: 'Transacción' }, { titulo: 'Contenido' }, { titulo: 'Última carga' }, { titulo: 'Filas', num: true }, { titulo: 'Estado' }]}>
        {(fuentes || []).map(f => (
          <tr key={f.codigo}>
            <Celda className="font-medium">{f.codigo}</Celda><Celda>{f.contenido}</Celda>
            <Celda>{f.fecha ? fechaHora(f.fecha) : 'No la informa la API'}</Celda><Celda num>{numero(f.filas)}</Celda>
            <Celda>{f.error ? <><Pildora tono="bajo">Error</Pildora><Chico>{f.error}</Chico></>
              : f.filas ? <Pildora tono="ok">Con datos</Pildora> : <Pildora tono="medio">Vacía</Pildora>}</Celda>
          </tr>
        ))}
      </Tabla>
      <Nota className="mt-3">Los datos se cargan con los procesos de actualización de SAP. En esta página no se suben archivos.</Nota>
    </Tarjeta>
  );
}

function ListaEditable({ titulo, etiqueta, ejemplo, valores, alCambiar }) {
  const [nuevo, setNuevo] = useState('');
  function agregar(e) {
    e.preventDefault();
    const valor = nuevo.trim().toUpperCase();
    if (valor && !valores.includes(valor)) alCambiar([...valores, valor]);
    setNuevo('');
  }
  return <>
    <h3 className="mt-4 mb-2 text-[13px] text-suave">{titulo}</h3>
    <div className="mb-2.5 flex flex-wrap gap-2">
      {valores.map(v => (
        <span key={v} className="flex items-center gap-1 rounded-full bg-fondo py-1 pr-1.5 pl-3">{v}
          <button type="button" aria-label={`Quitar ${v}`} className="grid size-5 place-items-center rounded-full text-suave hover:bg-rojo-claro hover:text-rojo" onClick={() => alCambiar(valores.filter(x => x !== v))}>×</button>
        </span>
      ))}
      {!valores.length && <Nota>Lista vacía.</Nota>}
    </div>
    <form onSubmit={agregar} className="flex gap-2">
      <Entrada aria-label={etiqueta} maxLength={100} placeholder={ejemplo} value={nuevo} onChange={e => setNuevo(e.target.value)} />
      <Boton type="submit" variante="linea">Agregar</Boton>
    </form>
  </>;
}

const NUMEROS = [
  ['toleranciaDias', 'Tolerancia de la fecha de ejecución (± días)', 90],
  ['limiteNotificarDias', 'Límite para notificar después de terminar (días)', 90],
  ['toleranciaHoras', 'Diferencia aceptada entre horas planificadas y notificadas (± %)', 100]
];

export default function Parametros() {
  const [datos, setDatos] = useState(null);
  const [sinTablas, setSinTablas] = useState(false);
  const [lineasSap, setLineasSap] = useState([]);
  const [mensaje, setMensaje] = useState({ tipo: 'cargando', texto: 'Consultando los datos de SAP…' });
  const [guardando, setGuardando] = useState(false);
  const [version, setVersion] = useState(0);
  const cambiar = cambio => setDatos({ ...datos, ...cambio });

  const fallar = useCallback(e => { console.error(e); setMensaje({ tipo: 'error', texto: e.message }); }, []);

  useEffect(() => {
    let vigente = true;
    leerParametros().then(r => {
      if (!vigente) return;
      setDatos(r.parametros);
      setSinTablas(r.sinTablas);
      setMensaje({ texto: '' });
    }).catch(e => { if (vigente) fallar(e); });
    return () => { vigente = false; };
  }, [fallar]);

  useEffect(() => {
    let vigente = true;
    traerTabla('ip18').then(({ data }) => { if (vigente) setLineasSap(data.map(p => p.descripcion)); }).catch(e => { if (vigente) fallar(e); });
    return () => { vigente = false; };
  }, [version, fallar]);

  async function guardar(e) {
    e.preventDefault();
    setGuardando(true);
    try {
      const valor = { ...datos };
      for (const [clave] of NUMEROS) valor[clave] = Number(datos[clave]);
      await guardarParametros(valor);
      setMensaje({ tipo: 'ok', texto: 'Parámetros guardados. Las sugerencias de SAP ya usan estos valores.' });
    } catch (e) {
      fallar(e);
    }
    setGuardando(false);
  }

  // Se conservan las guardadas aunque SAP ya no las traiga
  const lineas = datos ? unicos([...lineasSap, ...datos.lineasCriticas]) : [];
  const marcarLinea = l => cambiar({ lineasCriticas: datos.lineasCriticas.includes(l) ? datos.lineasCriticas.filter(x => x !== l) : [...datos.lineasCriticas, l] });

  return (
    <Pagina titulo="Fuentes y parámetros" antetitulo="De dónde salen los datos y con qué reglas se revisan" acciones={<>
      <Boton variante="linea" onClick={async () => { await borrarCache(); setVersion(v => v + 1); }}>Actualizar datos</Boton>
      <Boton type="submit" form="parametros" disabled={!datos || guardando || sinTablas}>{guardando ? 'Guardando…' : 'Guardar parámetros'}</Boton>
    </>}>
      {sinTablas && <AvisoTablas />}
      <Mensaje tipo={mensaje.tipo}>{mensaje.texto}</Mensaje>

      <div className="grid items-start gap-4 xl:grid-cols-[3fr_2fr]">
        <div className="grid min-w-0 gap-4">
          <Fuentes key={version} />
          <Tarjeta titulo="Lo que se debe comprobar a mano">
            <ul className="list-disc space-y-2 pl-5">
              <li><strong>MB51:</strong> repuestos, solo si la orden no tiene salidas de almacén.</li>
              <li><strong>IW49N:</strong> horas planificadas y tiempo de paro, solo si la orden no tiene actividades cargadas, aún no tiene horas notificadas o usa una unidad que no se puede convertir.</li>
              <li><strong>MB25:</strong> reservas de la orden. MB51 solo muestra lo que ya salió del almacén.</li>
              <li><strong>CAPEX:</strong> medida de inversión de los repuestos comprados por contingencia.</li>
            </ul>
          </Tarjeta>
          {datos && (
            <Tarjeta titulo="Líneas y áreas críticas" nota="Si no marca ninguna, se muestran todas">
              <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
                {lineas.map(l => (
                  <label key={l} className="flex cursor-pointer items-center gap-2"><input type="checkbox" className="size-4 flex-none accent-azul" checked={datos.lineasCriticas.includes(l)} onChange={() => marcarLinea(l)} /> {l}</label>
                ))}
              </div>
            </Tarjeta>
          )}
        </div>

        {datos && (
          <div className="grid min-w-0 gap-4">
            <Tarjeta titulo="Acordado con el staff">
              <form id="parametros" onSubmit={guardar} className="grid gap-3">
                {NUMEROS.map(([clave, etiqueta, maximo]) => (
                  <Campo key={clave} etiqueta={etiqueta}>{id => <Entrada id={id} type="number" required min="0" max={maximo} step="1" value={datos[clave]} onChange={e => cambiar({ [clave]: e.target.value })} />}</Campo>
                ))}
              </form>
            </Tarjeta>
            <Tarjeta titulo="Insumos básicos" nota="No cuentan como repuesto: trapos, lubricantes y limpieza">
              <ListaEditable titulo="Por grupo de artículos de MM60" etiqueta="Grupo de artículos" ejemplo="Ej.: MGR053" valores={datos.gruposInsumos} alCambiar={v => cambiar({ gruposInsumos: v })} />
              <ListaEditable titulo="Por la palabra con que empieza el material" etiqueta="Palabra" ejemplo="Ej.: LIJA" valores={datos.palabrasInsumos} alCambiar={v => cambiar({ palabrasInsumos: v })} />
            </Tarjeta>
          </div>
        )}
      </div>
    </Pagina>
  );
}
