// Textos, números y fechas. Las fechas de SAP son textos AAAA-MM-DD.

export const numero = (v, decimales = 0) => v == null ? '—'
  : v.toLocaleString('es-EC', { minimumFractionDigits: decimales, maximumFractionDigits: decimales });

export const dinero = v => v == null ? '—' : `${v < 0 ? '-' : ''}$ ${numero(Math.abs(v), 2)}`;

// Número con coma decimal para los textos
export const conComa = v => String(v).replace('.', ',');

export const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

export const normalizar = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();

export const redondear = v => Math.round((v + Number.EPSILON) * 100) / 100;

export const promedio = lista => lista.length ? lista.reduce((s, v) => s + v, 0) / lista.length : null;

export const fechaCorta = f => f ? f.slice(0, 10).split('-').reverse().join('/') : '—';

export const nombreMes = mes => {
  const t = new Date(`${mes}-01T12:00:00`).toLocaleDateString('es-EC', { month: 'long', year: 'numeric' }).replace(' de ', ' ');
  return t[0].toUpperCase() + t.slice(1);
};

export const fechaHora = f => f ? new Date(f).toLocaleString('es-EC', {
  timeZone: 'America/Guayaquil', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false
}).replace(',', '') : 'Sin fecha';

// Fecha de hoy en Ecuador
export const hoyLocal = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Guayaquil' });

// Date.parse lee AAAA-MM-DD en UTC, sin saltos de zona horaria
export const diasEntre = (desde, hasta) =>
  Math.round((Date.parse(hasta.slice(0, 10)) - Date.parse(desde.slice(0, 10))) / 86400000);

export const sumarDias = (fecha, dias) => new Date(Date.parse(fecha) + dias * 86400000).toISOString().slice(0, 10);

export const ultimoDiaDe = mes => {
  const [ano, m] = mes.split('-').map(Number);
  return new Date(Date.UTC(ano, m, 0)).toISOString().slice(0, 10);
};

export function agrupar(lista, clave) {
  const mapa = new Map();
  for (const x of lista) {
    const k = clave(x);
    if (mapa.has(k)) mapa.get(k).push(x); else mapa.set(k, [x]);
  }
  return mapa;
}

// Valores distintos y con dato, en orden alfabético
export const unicos = valores => [...new Set(valores.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
