import { memo, useMemo, useState } from 'react';
import { descargarCsv } from '../../comun/descargar.js';
import { CamposFecha, useFiltroFecha } from '../../comun/filtroFecha.jsx';
import { nombreMes, numero, plural, unicos } from '../../comun/formato.js';
import { Barras, COLORES, Dona } from '../../comun/Grafico.jsx';
import { Boton, Campo, Celda, Kpi, Lista, Mensaje, Nota, Pagina, Paginador, paginar, Pildora, Tabla, Tarjeta } from '../../comun/ui.jsx';
import { useRefresco } from '../../comun/useRefresco.js';
import { consultarAvisos, indicadores, porMes, promedioPor, tieneOrden } from './datos.js';

const POR_PAGINA = 100;
const META_DIAS = 3;
const SIN_AVISOS = [];

const COLOR_ESTADO = {
  'Aviso cerrado': COLORES.verde, 'Aviso abierto': COLORES.rojo, Revisar: COLORES.naranja,
  'DENTRO DE TIEMPO': COLORES.verde, 'FUERA DE TIEMPO': COLORES.rojo, VENCIDO: COLORES.vino,
  'PENDIENTE DE EJECUCIÓN': COLORES.azul, REVISAR: COLORES.naranja
};
const TONO_ESTADO = { 'DENTRO DE TIEMPO': 'ok', 'FUERA DE TIEMPO': 'bajo', VENCIDO: 'bajo', 'PENDIENTE DE EJECUCIÓN': 'info', REVISAR: 'medio' };

const contar = (lista, campo) => [...Map.groupBy(lista, campo)]
  .map(([texto, avisos]) => [texto, avisos.length, COLOR_ESTADO[texto] || COLORES.gris]);

const COLUMNAS = [
  ['Responsable', a => a.responsable],
  ['Notificación', a => a.notificacion],
  ['Orden', a => a.orden],
  ['Status sistema', a => a.estadoSAPOrden],
  ['Descripción', a => a.descripcion],
  ['Descripción_1', a => a.descripcion1],
  ['Descripción_2', a => a.descripcion2],
  ['Fecha de aviso', a => a.fechaAviso],
  ['Fecha contab.', a => a.fechaContab],
  ['Días Notificación', a => a.dias],
  ['Estado Tiempo', a => a.estadoTiempo],
  ['Texto de notificación', a => a.textoNotificacion],
  ['Costo real', a => a.costoReal],
  ['Acción OT', a => tieneOrden(a.orden) ? 'OT existente' : 'Sin OT']
];

// Casillas de un filtro. Se guardan las que se quitan: un valor nuevo de SAP entra marcado
function Casillas({ titulo, valores, quitados, alCambiar }) {
  const marcados = valores.filter(v => !quitados.has(v)).length;
  const cambiar = valor => {
    const nuevos = new Set(quitados);
    if (!nuevos.delete(valor)) nuevos.add(valor);
    alCambiar(nuevos);
  };
  return (
    <fieldset className="min-w-0 rounded-lg bg-fondo p-3">
      <legend className="float-left mb-2 flex w-full items-center justify-between gap-2 font-semibold">
        {titulo}<span className="text-xs font-normal text-suave">{plural(marcados, 'seleccionado', 'seleccionados')}</span>
      </legend>
      <div className="clear-both max-h-36 overflow-y-auto">
        {valores.map(v => (
          <label key={v} className="flex cursor-pointer items-center gap-2.5 py-1">
            <input type="checkbox" className="size-4 accent-azul" checked={!quitados.has(v)} onChange={() => cambiar(v)} />{v}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const Graficos = memo(function Graficos({ lista }) {
  const areas = [...Map.groupBy(lista.filter(a => a.estadoFinal !== 'Revisar'), a => a.area)]
    .map(([area, avisos]) => ({ area, ...indicadores(avisos) })).sort((a, b) => b.total - a.total);
  const dias = promedioPor(lista, a => a.area).sort((a, b) => b[1] - a[1]);
  const meses = porMes(lista);
  const conPromedio = meses.filter(m => m.promedio !== null);
  const mesCorto = m => nombreMes(m.mes).slice(0, 3);
  const ano = meses.length ? `Año ${meses[0].mes.slice(0, 4)}` : '';

  return (
    <div className="mb-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      <Tarjeta titulo="Estado Final Aviso"><Dona etiqueta="Estado final" pares={contar(lista, a => a.estadoFinal)} /></Tarjeta>
      <Tarjeta titulo="Estado Tiempo"><Dona etiqueta="Estado de tiempo" pares={contar(lista, a => a.estadoTiempo)} /></Tarjeta>
      <Tarjeta titulo="Avisos por Responsable y Estado Final">
        <Barras horizontal etiqueta="Avisos por responsable" textos={areas.map(a => a.area)} series={[
          { nombre: 'Abiertos', datos: areas.map(a => a.abiertos), color: COLORES.rojo },
          { nombre: 'Cerrados', datos: areas.map(a => a.cerrados), color: COLORES.verde }]} />
      </Tarjeta>
      <Tarjeta titulo="Promedio Días Notificación por Mes" nota={ano}>
        <Barras etiqueta="Promedio de días por mes" decimales={1} meta={{ valor: META_DIAS, texto: `Meta ${META_DIAS} días` }} textos={conPromedio.map(mesCorto)}
          series={[{ nombre: 'Promedio', datos: conPromedio.map(m => m.promedio), color: conPromedio.map(m => m.promedio > META_DIAS ? '#f59e0b' : COLORES.azul) }]} />
      </Tarjeta>
      <Tarjeta titulo="Promedio Días por Responsable">
        <Barras horizontal etiqueta="Promedio de días por responsable" decimales={1} textos={dias.map(d => d[0])}
          series={[{ nombre: 'Promedio', datos: dias.map(d => d[1]), color: COLORES.naranja }]} />
      </Tarjeta>
      <Tarjeta titulo="Avisos por Mes y Estado Final" nota={ano}>
        <Barras etiqueta="Avisos por mes" textos={meses.map(mesCorto)} series={[
          { nombre: 'Abiertos', datos: meses.map(m => m.abiertos), color: COLORES.azul },
          { nombre: 'Cerrados', datos: meses.map(m => m.cerrados), color: COLORES.verde },
          { nombre: 'Revisar', datos: meses.map(m => m.revisar), color: COLORES.naranja }]} />
      </Tarjeta>
    </div>
  );
});

const NINGUNO = new Set();
const SIN_FILTROS = { clase: '', estados: NINGUNO, tiempos: NINGUNO, areas: NINGUNO };

export default function Avisos() {
  const { datos, error, cargando, actualizar } = useRefresco(consultarAvisos);
  const avisos = datos?.lista || SIN_AVISOS;
  const [filtros, setFiltros] = useState(SIN_FILTROS);
  const [pagina, setPagina] = useState(1);
  const fecha = useFiltroFecha(useMemo(() => avisos.map(a => a.fechaISO), [avisos]));

  const valores = useMemo(() => ({
    clases: unicos(avisos.map(a => a.clasificacion)),
    estados: unicos(avisos.map(a => a.estadoFinal)),
    tiempos: unicos(avisos.map(a => a.estadoTiempo)),
    areas: unicos(avisos.map(a => a.area))
  }), [avisos]);

  const { mes, dia } = fecha;
  const lista = useMemo(() => avisos.filter(a =>
    fecha.acepta(a.fechaISO)
    && (!filtros.clase || a.clasificacion === filtros.clase)
    && !filtros.estados.has(a.estadoFinal)
    && !filtros.tiempos.has(a.estadoTiempo)
    && !filtros.areas.has(a.area)
  ), [avisos, filtros, mes, dia]);

  const cambiar = (campo, valor) => { setFiltros({ ...filtros, [campo]: valor }); setPagina(1); };
  const k = indicadores(lista);
  const hoja = paginar(lista, pagina, POR_PAGINA);

  return (
    <Pagina titulo="Control de Avisos SAP" antetitulo="Seguimiento de avisos, estados, responsables y tiempos de notificación"
      acciones={<>
        <Nota>Última actualización SAP: <strong>{datos?.actualizado || 'Sin información'}</strong></Nota>
        <Boton disabled={cargando} onClick={actualizar}>Actualizar ahora</Boton>
        <Boton variante="linea" disabled={!lista.length}
          onClick={() => descargarCsv('detalle_avisos_sap.csv', COLUMNAS.map(c => c[0]), lista.map(a => COLUMNAS.map(c => c[1](a))))}>Descargar detalle</Boton>
      </>}>

      <Mensaje tipo="error">{error && `${error}${datos ? ' Se muestran los datos anteriores.' : ''}`}</Mensaje>
      <Mensaje tipo="aviso">{datos?.sinTiempo && 'El estado de tiempo no está disponible: los avisos salen como Revisar.'}</Mensaje>
      <Mensaje tipo="cargando">{!datos && !error && 'Consultando los avisos de SAP…'}</Mensaje>

      <Tarjeta titulo="Filtros de consulta" className="mb-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <CamposFecha filtro={fecha} etiquetaDia="Día de la fecha de aviso" />
          <Campo etiqueta="Clasificación aviso">{id => (
            <Lista id={id} value={filtros.clase} onChange={e => cambiar('clase', e.target.value)} opciones={[['', 'Todas las clasificaciones'], ...valores.clases]} />
          )}</Campo>
          <Casillas titulo="Estado final aviso" valores={valores.estados} quitados={filtros.estados} alCambiar={v => cambiar('estados', v)} />
          <Casillas titulo="Estado de tiempo" valores={valores.tiempos} quitados={filtros.tiempos} alCambiar={v => cambiar('tiempos', v)} />
          <Casillas titulo="Responsable" valores={valores.areas} quitados={filtros.areas} alCambiar={v => cambiar('areas', v)} />
        </div>
        <Boton variante="texto" className="mt-2" onClick={() => { setFiltros(SIN_FILTROS); fecha.limpiar(); setPagina(1); }}>Limpiar filtros</Boton>
      </Tarjeta>

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
        <Kpi nombre="Avisos Totales" valor={numero(k.total)} />
        <Kpi nombre="Avisos Cerrados" valor={numero(k.cerrados)} />
        <Kpi nombre="Avisos Abiertos" valor={numero(k.abiertos)} />
        <Kpi nombre="% Cierre" valor={`${numero(k.cierre, 1)} %`} />
        <Kpi nombre="Promedio Días Notificación" valor={numero(k.promedio, 1)} />
      </div>

      <Graficos lista={lista} />

      <Tarjeta titulo="Detalle de Avisos" nota={plural(lista.length, 'aviso', 'avisos')} sinRelleno className="overflow-hidden">
        <Tabla minimo={1700} alto={620} vacia="No hay avisos con estos filtros." columnas={COLUMNAS.map(([titulo]) => ({ titulo, num: ['Días Notificación', 'Costo real'].includes(titulo) }))}>
          {hoja.visibles.map((a, i) => (
            <tr key={`${a.notificacion}-${i}`} className="hover:bg-fondo">
              <Celda>{a.responsable}</Celda>
              <Celda className="font-semibold">{a.notificacion}</Celda>
              <Celda>{a.orden}</Celda>
              <Celda>{a.estadoSAPOrden}</Celda>
              <Celda>{a.descripcion}</Celda>
              <Celda>{a.descripcion1}</Celda>
              <Celda>{a.descripcion2}</Celda>
              <Celda>{a.fechaAviso}</Celda>
              <Celda>{a.fechaContab}</Celda>
              <Celda num>{numero(a.dias, 2)}</Celda>
              <Celda><Pildora tono={TONO_ESTADO[a.estadoTiempo]}>{a.estadoTiempo}</Pildora></Celda>
              <Celda>{a.textoNotificacion}</Celda>
              <Celda num>{numero(a.costoReal, 2)}</Celda>
              <Celda className="whitespace-nowrap">{tieneOrden(a.orden)
                ? <span className="font-medium text-verde">✓ OT {a.orden}</span>
                : <Boton variante="chico" disabled title="Pendiente conectar el backend seguro de creación de OT">+ Crear OT</Boton>}</Celda>
            </tr>
          ))}
        </Tabla>
        <div className="flex justify-end border-t border-borde p-3"><Paginador pagina={hoja.pagina} paginas={hoja.paginas} alCambiar={setPagina} /></div>
      </Tarjeta>
    </Pagina>
  );
}
