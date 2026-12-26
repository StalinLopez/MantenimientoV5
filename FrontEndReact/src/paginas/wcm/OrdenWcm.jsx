import { useEffect, useRef, useState } from 'react';
import { Link, useBlocker, useParams } from 'react-router-dom';
import { EnlaceArchivo, Foto } from '../../comun/Archivo.jsx';
import { conComa, dinero, fechaCorta, numero, plural, redondear } from '../../comun/formato.js';
import { AreaTexto, Boton, Campo, Celda, Entrada, Lista, Mensaje, Nota, Pagina, Pildora, Segmentos, Tabla, Tarjeta } from '../../comun/ui.jsx';
import { usePersona } from '../../sesion/persona.js';
import { agregarAMuestra, guardarRevision, leerParametros, leerRevision, quitarEvidencia, rutaEvidencia, subirEvidencia } from './almacen.js';
import { CRITERIOS, horasNotificacion, resultadoRevision, TEXTO_SALIDAS } from './calculos.js';
import { AvisoTablas, MARCAS, Resultado, TIPOS_EVIDENCIA, UltimaCarga } from './comun.jsx';
import { cargarOrden } from './datos.js';
import { prepararArchivo } from './foto.js';

const SUGERENCIAS = {
  cumple: { tono: 'ok', texto: 'SAP sugiere: cumple' },
  no: { tono: 'bajo', texto: 'SAP sugiere: no cumple' },
  na: { tono: 'info', texto: 'SAP sugiere: no aplica' },
  revisar: { tono: 'medio', texto: 'Comprobar en SAP' }
};
const COLOR_MARCA = { cumple: 'bg-verde text-white', no: 'bg-rojo text-white', na: undefined };

const Datos = ({ pares }) => (
  <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
    {pares.map(([nombre, valor]) => <div key={nombre} className="min-w-0 wrap-anywhere"><dt className="text-xs text-suave">{nombre}</dt><dd className="font-medium">{valor || '—'}</dd></div>)}
  </dl>
);

// ---------- Datos de SAP ----------

function Cabecera({ fila, estado }) {
  const o = fila.orden;
  const p = fila.posicion;
  return (
    <Tarjeta className="mb-4">
      <div className="flex flex-wrap items-center gap-3"><p className="text-lg font-medium">{o.descripcion}</p><Resultado estado={estado} /></div>
      <p className="mt-1 mb-4 text-suave">{[`${o.descripcionEquipo} (${o.equipo})`, p?.ubicacion_tecnica, fila.linea].filter(Boolean).join(' · ')}</p>
      <Datos pares={[['Plan', o.planMantPrev], ['Clase', [o.claseOrden, p?.clase_actividad_pm].filter(Boolean).join(' · ')], ['Puesto', o.responsable],
        ['Estado', o.estadoOrden.replace('ORDEN ', '')], ['Hoja de ruta', fila.hojaRuta], ['Costo plan', dinero(o.costoPlan)],
        ['Costo real IW39', dinero(o.costoReal)], ['Costo calculado', dinero(fila.materiales.costo)]]} />
    </Tarjeta>
  );
}

function Materiales({ fila }) {
  const m = fila.materiales;
  return (
    <Tarjeta titulo="Materiales usados" nota="MB51 261/262 · precio de MM60">
      <Mensaje tipo="aviso">{TEXTO_SALIDAS[fila.salidas]}</Mensaje>
      <Tabla vacia="Esta orden no tiene salidas de almacén en MB51."
        columnas={[{ titulo: 'Material' }, { titulo: 'Descripción' }, { titulo: 'Tipo' }, { titulo: 'Cant.', num: true }, { titulo: 'Precio', num: true }, { titulo: 'Costo', num: true }]}
        pie={<tr className="font-semibold"><Celda colSpan={5}>Total</Celda><Celda num>{numero(m.costo, 2)}</Celda></tr>}>
        {m.lista.map(x => (
          <tr key={x.material}>
            <Celda>{x.material}</Celda><Celda>{x.descripcion}</Celda>
            <Celda>{x.insumo ? <Pildora>Insumo básico</Pildora> : <Pildora tono="info">Repuesto</Pildora>}</Celda>
            <Celda num>{numero(x.cantidad, Number.isInteger(x.cantidad) ? 0 : 2)}</Celda><Celda num>{numero(x.precio, 2)}</Celda><Celda num>{numero(x.costo, 2)}</Celda>
          </tr>
        ))}
      </Tabla>
      {m.sinPrecio > 0 && <Nota className="mt-3">{plural(m.sinPrecio, 'material no tiene', 'materiales no tienen')} precio en MM60: el costo calculado queda por debajo del real.</Nota>}
    </Tarjeta>
  );
}

function Procedimientos({ lista }) {
  return (
    <Tarjeta titulo="Procedimientos de la orden" nota="IW49N">
      <Tabla vacia={lista ? 'Esta orden no tiene procedimientos cargados de IW49N.' : 'No se pudieron consultar los procedimientos de IW49N.'}
        columnas={[{ titulo: 'Operación' }, { titulo: 'Procedimiento' }, { titulo: 'Puesto' }, { titulo: 'Duración', num: true }]}>
        {(lista || []).map((a, i) => (
          <tr key={i}>
            <Celda>{a.operacion || '—'}</Celda><Celda>{a.descripcion || 'Sin texto'}</Celda><Celda>{a.puesto || '—'}</Celda>
            <Celda num>{a.horas == null ? `${conComa(a.duracion)} ${a.unidad || '(sin unidad)'}` : `${conComa(redondear(a.horas))} h`}</Celda>
          </tr>
        ))}
      </Tabla>
    </Tarjeta>
  );
}

function Notificacion({ fila }) {
  const n = fila.notif;
  // SAP crea muchas notificaciones vacías por orden: solo se cuentan
  const conDatos = n.validas.filter(x => x.texto_notificacion || horasNotificacion(x));
  const vacias = n.validas.length - conDatos.length;
  return (
    <Tarjeta titulo="Notificación (IW47)">
      <Datos pares={[['Fecha plan', fechaCorta(fila.orden.fechaPlanilla)], ['Ejecución', fechaCorta(fila.fin)], ['Notificada', fechaCorta(n.creada)], ['Trabajo real', n.horas ? `${numero(n.horas, 1)} h` : '—']]} />
      {conDatos.map((x, i) => (
        <blockquote key={i} className="mt-3 rounded-lg bg-fondo px-4 py-3 wrap-anywhere">
          {x.texto_notificacion ? `“${x.texto_notificacion}”` : 'Sin texto'}
          <Nota>Notificación {x.notificacion} · operación {x.operacion} · {x.pto_trab_real || 'sin puesto'} · {numero(horasNotificacion(x), 1)} h</Nota>
        </blockquote>
      ))}
      {vacias > 0 && <Nota className="mt-3">{plural(vacias, 'notificación', 'notificaciones')} sin texto ni horas.</Nota>}
      {!n.validas.length && <Nota className="mt-3">No hay notificaciones válidas en IW47.</Nota>}
    </Tarjeta>
  );
}

// ---------- Marcas de la persona que revisa ----------

function Criterio({ criterio: c, sap, marca, observacion, alMarcar, alObservar }) {
  const opciones = ['cumple', 'no', ...(c.na ? ['na'] : [])].map(v => [v, MARCAS[v], COLOR_MARCA[v]]);
  return (
    <li className="grid gap-2 py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <strong className="font-medium">{c.nombre}</strong>
        {c.id !== 'capex' && <Pildora tono={SUGERENCIAS[sap.sugerencia].tono}>{SUGERENCIAS[sap.sugerencia].texto}</Pildora>}
      </div>
      <Nota className="wrap-anywhere">{sap.texto}</Nota>
      <Segmentos nombre={c.id} etiqueta={c.nombre} valor={marca} opciones={opciones} alCambiar={alMarcar} />
      <Entrada maxLength={500} aria-label={`Observación: ${c.nombre}`} placeholder="Observación" value={observacion} onChange={e => alObservar(e.target.value)} />
    </li>
  );
}

function Evidencias({ lista, ocupado, alSubir, alQuitar, alFallar }) {
  const [tipo, setTipo] = useState('ANTES');
  const archivo = useRef(null);
  return (
    <Tarjeta titulo="Evidencias" nota="Foto JPG o PNG, o PDF de hasta 4 MB">
      {!lista.length && <Nota className="mb-3.5">Aún no hay fotos ni PDA de esta orden.</Nota>}
      <div className="mb-3.5 grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-3">
        {lista.map(e => (
          <figure key={e.id} className="overflow-hidden rounded-lg border border-borde">
            <EnlaceArchivo ruta={rutaEvidencia(e.id)} alFallar={alFallar} className="grid h-36 w-full place-items-center bg-fondo">
              {e.mime.startsWith('image/') ? <Foto ruta={rutaEvidencia(e.id)} alt={`${TIPOS_EVIDENCIA[e.tipo]}: ${e.nombre}`} className="h-36 w-full object-cover" /> : <strong>Abrir PDF</strong>}
            </EnlaceArchivo>
            <figcaption className="flex items-center justify-between gap-1.5 px-2.5 py-1.5 text-[12.5px] wrap-anywhere">
              <span><strong>{TIPOS_EVIDENCIA[e.tipo]}</strong> {e.nombre}</span>
              <Boton variante="peligro" disabled={ocupado} aria-label={`Eliminar ${e.nombre}`} onClick={() => { if (confirm('¿Eliminar esta evidencia?')) alQuitar(e.id); }}>Eliminar</Boton>
            </figcaption>
          </figure>
        ))}
      </div>
      <div className="flex gap-2">
        <Lista aria-label="Tipo de evidencia" value={tipo} onChange={e => setTipo(e.target.value)} opciones={Object.entries(TIPOS_EVIDENCIA)} />
        <Boton variante="linea" disabled={ocupado} onClick={() => archivo.current.click()}>Subir archivo</Boton>
        <input ref={archivo} type="file" hidden accept="image/jpeg,image/png,application/pdf" onChange={e => {
          const [elegido] = e.target.files;
          e.target.value = '';
          if (elegido) alSubir(tipo, elegido);
        }} />
      </div>
    </Tarjeta>
  );
}

function Revision({ fila, guardada, actualizado, sinTablas }) {
  const persona = usePersona();
  const o = fila.orden;
  const [formulario, setFormulario] = useState(() => ({
    marcas: guardada?.marcas || {},
    observaciones: guardada?.observaciones || {},
    accionMejora: guardada?.accionMejora || '',
    revisor: guardada?.revisor || localStorage.getItem('wcm-revisor') || persona.nombre
  }));
  const [evidencias, setEvidencias] = useState(guardada?.evidencias || []);
  const [enMuestra, setEnMuestra] = useState(Boolean(guardada));
  const [sinGuardar, setSinGuardar] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [mensaje, setMensaje] = useState({ texto: '' });
  const campoRevisor = useRef(null);

  const cambiar = cambio => { setFormulario({ ...formulario, ...cambio }); setSinGuardar(true); };
  const { estado, marcadas } = resultadoRevision(formulario);

  // Al cerrar la pestaña avisa el navegador; al ir a otra página del portal, este aviso
  useEffect(() => {
    if (!sinGuardar) return;
    const avisar = e => e.preventDefault();
    window.addEventListener('beforeunload', avisar);
    return () => window.removeEventListener('beforeunload', avisar);
  }, [sinGuardar]);
  const bloqueo = useBlocker(sinGuardar);
  useEffect(() => {
    if (bloqueo.state !== 'blocked') return;
    if (confirm('Hay cambios sin guardar en esta revisión. ¿Salir sin guardarlos?')) bloqueo.proceed(); else bloqueo.reset();
  }, [bloqueo]);

  async function hacer(accion, texto) {
    setOcupado(true);
    try {
      await accion();
      setMensaje({ tipo: 'ok', texto });
    } catch (e) {
      console.error(e);
      setMensaje({ tipo: 'error', texto: e.message });
    }
    setOcupado(false);
  }

  // Solo llena lo que falta y donde SAP tiene respuesta: no cambia lo ya marcado
  function usarSugerencias() {
    const nuevas = CRITERIOS.map(c => [c.id, fila.criterios[c.id].sugerencia])
      .filter(([id, sugerencia]) => sugerencia !== 'revisar' && !formulario.marcas[id]);
    if (nuevas.length) cambiar({ marcas: { ...formulario.marcas, ...Object.fromEntries(nuevas) } });
    setMensaje({ tipo: 'aviso', texto: nuevas.length
      ? `Se marcaron ${plural(nuevas.length, 'característica', 'características')} con lo que dice SAP. Revíselas antes de guardar.`
      : 'No quedan características que SAP pueda sugerir.' });
  }

  function guardar() {
    const revisor = formulario.revisor.trim();
    if (!revisor) {
      campoRevisor.current.focus();
      setMensaje({ tipo: 'error', texto: 'Escriba quién hace la revisión.' });
      return;
    }
    const observaciones = Object.fromEntries(Object.entries(formulario.observaciones).map(([id, t]) => [id, t.trim()]).filter(([, t]) => t));
    hacer(async () => {
      await guardarRevision(o.orden, { mes: o.fechaPlanilla.slice(0, 7), marcas: formulario.marcas, observaciones, accionMejora: formulario.accionMejora.trim(), revisor });
      localStorage.setItem('wcm-revisor', revisor);
      setEnMuestra(true);
      setSinGuardar(false);
    }, 'Revisión guardada.');
  }

  // Las marcas sin guardar del formulario no se tocan
  const refrescarEvidencias = async () => setEvidencias((await leerRevision(o.orden))?.evidencias || []);

  const subir = (tipo, archivo) => hacer(async () => {
    const listo = await prepararArchivo(archivo);
    await agregarAMuestra([o]);
    setEnMuestra(true);
    await subirEvidencia(o.orden, tipo, listo);
    await refrescarEvidencias();
  }, 'Evidencia guardada.');

  const quitar = id => hacer(async () => { await quitarEvidencia(id); await refrescarEvidencias(); }, 'Evidencia eliminada.');

  return <>
    <Cabecera fila={fila} estado={!enMuestra && !sinGuardar ? 'fuera' : estado} />
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <fieldset disabled={ocupado} className="grid min-w-0 gap-4">
        {['Planificación', 'Ejecución', 'Evidencia'].map(fase => (
          <Tarjeta key={fase} titulo={fase}>
            <ul className="-my-3.5 divide-y divide-borde">
              {CRITERIOS.filter(c => c.fase === fase).map(c => (
                <Criterio key={c.id} criterio={c} sap={fila.criterios[c.id]} marca={formulario.marcas[c.id]} observacion={formulario.observaciones[c.id] || ''}
                  alMarcar={v => cambiar({ marcas: { ...formulario.marcas, [c.id]: v } })}
                  alObservar={t => cambiar({ observaciones: { ...formulario.observaciones, [c.id]: t } })} />
              ))}
            </ul>
          </Tarjeta>
        ))}
      </fieldset>

      <div className="grid min-w-0 gap-4">
        <Materiales fila={fila} />
        <Procedimientos lista={fila.actividades} />
        <Notificacion fila={fila} />
        <Evidencias lista={evidencias} ocupado={ocupado || sinTablas} alSubir={subir} alQuitar={quitar} alFallar={texto => setMensaje({ tipo: 'error', texto })} />
        <Tarjeta>
          <Campo etiqueta="Acción de mejora del plan" className="mb-4">{id => <AreaTexto id={id} maxLength={2000} disabled={ocupado} value={formulario.accionMejora}
            placeholder="Ej.: agregar instrucciones de torque al texto de la operación 0010" onChange={e => cambiar({ accionMejora: e.target.value })} />}</Campo>
          <Campo etiqueta="Revisado por">{id => <input id={id} ref={campoRevisor} maxLength={80} autoComplete="name" disabled={ocupado} value={formulario.revisor}
            className="min-h-10 w-full rounded-lg border border-borde-campo bg-white px-3" onChange={e => cambiar({ revisor: e.target.value })} />}</Campo>
        </Tarjeta>
        <UltimaCarga fecha={actualizado} />
      </div>
    </div>

    <div className="sticky bottom-0 z-2 mt-5 rounded-xl border border-borde bg-white px-4 py-3 shadow-[0_-4px_16px_#14202e14]">
      <Mensaje tipo={mensaje.tipo}>{mensaje.texto}</Mensaje>
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="mr-auto text-suave">{marcadas} de {CRITERIOS.length} características marcadas{sinGuardar && ' · sin guardar'}</span>
        <Boton variante="linea" disabled={ocupado} onClick={usarSugerencias}>Usar sugerencias de SAP</Boton>
        <Boton disabled={ocupado || sinTablas} onClick={guardar}>{ocupado ? 'Guardando…' : 'Guardar revisión'}</Boton>
      </div>
    </div>
  </>;
}

async function cargar(numeroOrden) {
  if (!/^\d{1,20}$/.test(numeroOrden)) throw new Error('El número de orden no es válido. Vuelva al listado y elija una.');
  const { parametros, sinTablas } = await leerParametros();
  const [datos, guardada] = await Promise.all([cargarOrden(numeroOrden, parametros), leerRevision(numeroOrden)]);
  if (!datos) throw new Error(`La orden ${numeroOrden} no existe en IW39 o no pertenece a un plan de mantenimiento preventivo.`);
  return { ...datos, guardada, sinTablas };
}

export default function OrdenWcm() {
  const { numero: numeroOrden } = useParams();
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let vigente = true;
    cargar(numeroOrden).then(d => { if (vigente) setDatos(d); })
      .catch(e => { console.error(e); if (vigente) setError(e.message); });
    return () => { vigente = false; };
  }, [numeroOrden]);

  return (
    <Pagina titulo={`Orden ${numeroOrden}`} antetitulo={<Link className="text-azul hover:underline" to="/wcm/ordenes">← Volver a órdenes</Link>}>
      <Mensaje tipo="error">{error}</Mensaje>
      <Mensaje tipo="cargando">{!datos && !error && 'Consultando los datos de SAP…'}</Mensaje>
      {datos?.sinTablas && <AvisoTablas />}
      {datos && <Revision {...datos} />}
    </Pagina>
  );
}
