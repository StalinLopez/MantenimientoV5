// Piezas visuales que comparten todas las páginas.

import { useEffect, useId, useRef } from 'react';

const unir = (...clases) => clases.filter(Boolean).join(' ');

// ---------- Página ----------

export function Pagina({ titulo, antetitulo, acciones, children }) {
  return (
    <div className="mx-auto max-w-[1700px] px-4 py-6 sm:px-7">
      <title>{`${titulo} | Portal de Mantenimiento`}</title>
      <header className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[13px] text-suave">{antetitulo}</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">{titulo}</h1>
        </div>
        {acciones && <div className="flex flex-wrap items-center gap-2.5 sm:[&>input]:w-44 sm:[&>select]:w-52">{acciones}</div>}
      </header>
      {children}
    </div>
  );
}

export function Tarjeta({ titulo, nota, className, sinRelleno, children }) {
  return (
    <section className={unir('min-w-0 rounded-xl border border-borde bg-white', !sinRelleno && 'p-5', className)}>
      {titulo && (
        <div className={unir('mb-3.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1', sinRelleno && 'px-5 pt-5')}>
          <h2 className="text-[17px] font-semibold">{titulo}</h2>
          {nota && <Nota>{nota}</Nota>}
        </div>
      )}
      {children}
    </section>
  );
}

export const Nota = ({ className, children }) => <p className={unir('text-[12.5px] text-suave', className)}>{children}</p>;

export function Kpi({ nombre, valor, nota, destacado, compacto }) {
  return (
    <article className={unir('min-w-0 rounded-xl border p-4', destacado ? 'border-morado bg-morado text-white' : 'border-borde bg-white')}>
      <p className={unir('text-[13px]', destacado ? 'text-[#e3d8ec]' : 'text-suave')}>{nombre}</p>
      <p className={unir('mt-1.5 font-semibold tabular-nums', compacto ? 'text-2xl' : 'text-4xl', destacado && 'text-amarillo')}>{valor}</p>
      {nota && <p className={unir('mt-1.5 text-[12.5px]', destacado ? 'text-[#e3d8ec]' : 'text-suave')}>{nota}</p>}
    </article>
  );
}

// ---------- Botones ----------

const BOTONES = {
  lleno: 'min-h-10 border border-azul bg-azul px-4 font-semibold text-white enabled:hover:bg-azul-oscuro',
  linea: 'min-h-10 border border-azul bg-white px-4 font-semibold text-azul enabled:hover:bg-azul-claro',
  chico: 'min-h-9 border border-borde-campo bg-white px-3 enabled:hover:bg-fondo',
  texto: 'min-h-9 px-1.5 text-azul enabled:hover:underline',
  peligro: 'min-h-9 px-1.5 text-rojo enabled:hover:underline'
};

export const Boton = ({ variante = 'lleno', className, type = 'button', ...resto }) => (
  <button type={type} className={unir('rounded-lg whitespace-nowrap transition-colors disabled:opacity-50', BOTONES[variante], className)} {...resto} />
);

// ---------- Campos ----------

const CAMPO = 'min-h-10 w-full rounded-lg border border-borde-campo bg-white px-3 disabled:bg-fondo';

export const Entrada = ({ className, ...resto }) => <input className={unir(CAMPO, className)} {...resto} />;
export const AreaTexto = ({ className, ...resto }) => <textarea className={unir(CAMPO, 'min-h-20 py-2', className)} {...resto} />;

// opciones: lista de textos, o de pares [valor, texto]
export const Lista = ({ opciones, className, ...resto }) => (
  <select className={unir(CAMPO, className)} {...resto}>
    {opciones.map(o => Array.isArray(o) ? o : [o, o]).map(([valor, texto]) => <option key={valor} value={valor}>{texto}</option>)}
  </select>
);

// Pone la etiqueta sobre un campo: <Campo etiqueta="Mes">{id => <Lista id={id} />}</Campo>
export function Campo({ etiqueta, className, children }) {
  const id = useId();
  return (
    <div className={unir('min-w-0', className)}>
      <label htmlFor={id} className="mb-1 block text-[13px] text-suave">{etiqueta}</label>
      {children(id)}
    </div>
  );
}

// Elección entre pocas opciones, a la vista. opciones: [valor, texto, clase si está elegida]
export function Segmentos({ nombre, etiqueta, valor, opciones, alCambiar, className }) {
  return (
    <fieldset className={unir('flex max-w-full min-w-0 rounded-lg bg-[#e6ecf3] p-1', className)}>
      <legend className="sr-only">{etiqueta}</legend>
      {opciones.map(([v, texto, clase = 'bg-white text-tinta']) => (
        <label key={v} className="relative flex-1 cursor-pointer text-center">
          <input type="radio" name={nombre} value={v} checked={valor === v} onChange={() => alCambiar(v)} className="peer absolute inset-0 opacity-0" />
          <span className={unir('block rounded-md px-3 py-1.5 whitespace-nowrap peer-focus-visible:outline-2 peer-focus-visible:outline-azul', valor === v ? clase : 'text-suave')}>{texto}</span>
        </label>
      ))}
    </fieldset>
  );
}

// ---------- Estados ----------

const TONOS = {
  ok: 'bg-verde-claro text-verde',
  medio: 'bg-naranja-claro text-naranja',
  bajo: 'bg-rojo-claro text-rojo',
  info: 'bg-azul-claro text-azul-oscuro',
  gris: 'bg-[#e6ecf3] text-[#435367]'
};

export const Pildora = ({ tono, children }) => (
  <span className={unir('inline-block rounded-full px-2.5 py-0.5 text-[12.5px] font-medium whitespace-nowrap', TONOS[tono] || TONOS.gris)}>{children}</span>
);

const MENSAJES = { ok: TONOS.ok, aviso: TONOS.medio, error: TONOS.bajo, cargando: TONOS.info };

export function Mensaje({ tipo = 'ok', children }) {
  if (!children) return null;
  return <div role={tipo === 'error' ? 'alert' : 'status'} className={unir('mb-4 rounded-lg px-4 py-3', MENSAJES[tipo])}>{children}</div>;
}

// ---------- Tablas ----------

// columnas: [{ titulo, num, ancho, orden }]. Las filas van como hijos, con <Celda>.
export function Tabla({ columnas, vacia, minimo, alto, orden, alOrdenar, pie, children }) {
  const hayFilas = Array.isArray(children) ? children.length > 0 : Boolean(children);
  return (
    <div className="relative overflow-auto" style={{ maxHeight: alto }}>
      <table className="w-full border-collapse" style={{ minWidth: minimo }}>
        <thead className="sticky top-0 z-1 bg-[#f4f8fc]">
          <tr>{columnas.map((c, i) => (
            <th key={i} scope="col" aria-sort={c.orden && orden?.clave === c.orden ? (orden.sentido > 0 ? 'ascending' : 'descending') : undefined}
              className={unir('border-b border-borde px-3 py-2.5 text-[12.5px] font-semibold text-suave', c.num ? 'text-right' : 'text-left')}>
              {c.orden ? <button type="button" className="hover:text-azul" onClick={() => alOrdenar(c.orden)}>{c.titulo} {orden.clave === c.orden ? (orden.sentido > 0 ? '↑' : '↓') : '↕'}</button> : c.titulo}
            </th>
          ))}</tr>
        </thead>
        <tbody className="[&>tr:last-child>td]:border-0">
          {hayFilas ? children : <tr><Celda colSpan={columnas.length} className="py-6 text-center text-suave">{vacia}</Celda></tr>}
        </tbody>
        {pie && <tfoot>{pie}</tfoot>}
      </table>
    </div>
  );
}

export const Celda = ({ num, className, ...resto }) => (
  <td className={unir('border-b border-[#eaf0f6] px-3 py-2.5 align-top', num && 'text-right whitespace-nowrap tabular-nums', className)} {...resto} />
);

export const Chico = ({ className, children }) => <small className={unir('block text-xs text-suave', className)}>{children}</small>;

export function Paginador({ pagina, paginas, alCambiar }) {
  return (
    <div className="flex items-center gap-2">
      <Boton variante="chico" disabled={pagina <= 1} onClick={() => alCambiar(pagina - 1)}>Anterior</Boton>
      <span className="px-1 text-[13px] text-suave">Página {pagina} de {paginas}</span>
      <Boton variante="chico" disabled={pagina >= paginas} onClick={() => alCambiar(pagina + 1)}>Siguiente</Boton>
    </div>
  );
}

// Parte una lista en páginas; si la lista se acorta, se queda en la última
export function paginar(lista, pagina, porPagina) {
  const paginas = Math.max(1, Math.ceil(lista.length / porPagina));
  const actual = Math.min(pagina, paginas);
  return { paginas, pagina: actual, visibles: lista.slice((actual - 1) * porPagina, actual * porPagina) };
}

// ---------- Ventana ----------

// Se muestra mientras esté en la página: {abierto && <Ventana ...>}
export function Ventana({ titulo, detalle, ancho = 'max-w-2xl', alCerrar, children }) {
  const ref = useRef(null);
  const id = useId();
  useEffect(() => {
    const ventana = ref.current;
    ventana.showModal();
    return () => ventana.close();
  }, []);

  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={e => { if (e.target === ref.current) { e.preventDefault(); alCerrar(); } }}
      className={unir('max-h-[calc(100vh-40px)] w-[calc(100vw-24px)] rounded-xl p-6 text-tinta shadow-2xl backdrop:bg-marino/60', ancho)}>
      <header className="mb-4 flex items-start justify-between gap-4">
        <div><h2 id={id} className="text-lg font-semibold">{titulo}</h2>{detalle && <Nota>{detalle}</Nota>}</div>
        <Boton variante="texto" onClick={alCerrar}>Cerrar</Boton>
      </header>
      {children}
    </dialog>
  );
}
