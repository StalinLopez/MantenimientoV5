import { useEffect, useRef } from 'react';
import { descargarArchivo, enTandas } from '../../comun/api.js';
import { fechaHora, numero, plural } from '../../comun/formato.js';
import { rutaEvidencia } from './almacen.js';
import { CRITERIOS, PESO_CRITERIO, PUNTAJE_MAXIMO, resultadoRevision, resumenRevisiones } from './calculos.js';
import { MARCAS, RESULTADOS, TIPOS_EVIDENCIA } from './comun.jsx';

const esFoto = e => e.mime.startsWith('image/');

// Descarga las fotos de la muestra: { id: dirección }
export async function prepararFotos(revisiones) {
  const fotos = revisiones.flatMap(r => r.evidencias.filter(esFoto));
  const urls = await enTandas(fotos, e => descargarArchivo(rutaEvidencia(e.id)));
  return new Map(fotos.map((e, i) => [e.id, urls[i]]));
}

function resultadoGeneral(r, periodo) {
  const partes = `${plural(r.muestra, 'orden', 'órdenes')} en la muestra, ${plural(r.revisadas, 'revisada', 'revisadas')}, ${plural(r.cumplen, 'cumple', 'cumplen')}`;
  const porcentaje = r.puntaje == null ? '.' : ` (${numero(r.porcentaje, 1)} %).`;
  const puntaje = r.puntaje == null || !periodo.mesCompleto ? ''
    : ` Puntaje según el checklist: ${r.puntaje} de ${PUNTAJE_MAXIMO}, equivale a ${numero(r.ponderado, 2)} de ${PESO_CRITERIO}.`;
  return partes + porcentaje + puntaje + (r.revisadas < r.muestra ? ' Resultado parcial: faltan órdenes por revisar.' : '');
}

const CELDA = 'border-b border-borde px-1.5 py-1 text-left align-top wrap-anywhere';

function OrdenReporte({ revision: r, fila: f, fotos }) {
  const conFoto = r.evidencias.filter(esFoto);
  const documentos = r.evidencias.filter(e => !esFoto(e));
  return (
    <section className="mt-5 border-t-2 border-tinta pt-2.5">
      <h2 className="break-inside-avoid break-after-avoid text-sm font-semibold">Orden {r.orden} · {RESULTADOS[resultadoRevision(r).estado].texto}</h2>
      {f && <p className="my-1.5">{f.orden.descripcion}. {f.orden.descripcionEquipo}, {f.linea}</p>}
      <table className="w-full border-collapse text-[10px]">
        <thead><tr><th className={`${CELDA} w-[24%]`}>Característica</th><th className={`${CELDA} w-[12%]`}>Resultado</th><th className={CELDA}>Dato de SAP</th><th className={CELDA}>Observación</th></tr></thead>
        <tbody>{CRITERIOS.map(c => (
          <tr key={c.id} className="break-inside-avoid">
            <td className={CELDA}>{c.nombre}</td>
            <td className={CELDA}>{MARCAS[r.marcas[c.id]] || 'Sin marcar'}</td>
            <td className={CELDA}>{f && c.id !== 'capex' ? f.criterios[c.id].texto : ''}</td>
            <td className={CELDA}>{r.observaciones[c.id]}</td>
          </tr>
        ))}</tbody>
      </table>
      {r.accionMejora && <p className="my-1.5"><strong>Acción de mejora:</strong> {r.accionMejora}</p>}
      {documentos.length > 0 && <p className="my-1.5"><strong>Documentos adjuntos:</strong> {documentos.map(e => e.nombre).join(', ')}</p>}
      {conFoto.length > 0 && (
        <div className="grid grid-cols-3 gap-2">{conFoto.map(e => (
          <figure key={e.id} className="break-inside-avoid"><img src={fotos.get(e.id)} alt="" className="max-h-50 w-full object-contain" /><figcaption>{TIPOS_EVIDENCIA[e.tipo]}</figcaption></figure>
        ))}</div>
      )}
      {r.revisor && <p className="my-1.5">Revisado por {r.revisor}, {fechaHora(r.actualizado)}</p>}
    </section>
  );
}

// Solo se ve al imprimir. Abre la impresión cuando las fotos están listas y avisa al terminar
export default function Reporte({ datos, fotos, alTerminar }) {
  const ref = useRef(null);
  const terminar = useRef(alTerminar);

  useEffect(() => {
    let vigente = true;
    Promise.all([...ref.current.querySelectorAll('img')].map(img => img.decode().catch(() => {}))).then(() => {
      if (!vigente) return;
      window.print();
      terminar.current();
    });
    return () => { vigente = false; };
  }, []);

  const { periodo, filas, revisiones } = datos;
  const porOrden = new Map(filas.map(f => [f.orden.orden, f]));
  return (
    <div ref={ref} className="hidden bg-white text-[11px] print:block">
      <h1 className="text-xl font-bold">Mantenimiento preventivo · {periodo.nombre}</h1>
      <p className="my-1.5">{resultadoGeneral(resumenRevisiones(revisiones), periodo)}</p>
      {revisiones.map(r => <OrdenReporte key={r.orden} revision={r} fila={porOrden.get(r.orden)} fotos={fotos} />)}
    </div>
  );
}
