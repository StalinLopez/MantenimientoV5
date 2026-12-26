import { pedir } from '../../comun/api.js';
import { areaDe } from '../../comun/areas.js';

export const tieneOrden = valor => !['', '0', '0.0', '-'].includes(String(valor ?? '').trim());

const clave = v => String(v ?? '').trim();

// Cerrado = cerrado en SAP, o con la orden notificada o cerrada.
// Lo decide la API de estado de tiempo; sin esa respuesta no se puede saber.
function estadoFinal(atendido) {
  if (typeof atendido !== 'boolean') return 'Revisar';
  return atendido ? 'Aviso cerrado' : 'Aviso abierto';
}

// Une cada aviso de IW28 con su tiempo, por número de aviso y orden
function unir(avisos, tiempos) {
  const porAviso = new Map(tiempos.map(t => [clave(t.notificacion), t]));

  return avisos.map(a => {
    const encontrado = porAviso.get(clave(a.notificacion));
    const t = encontrado && clave(a.orden) === clave(encontrado.orden) ? encontrado : null;
    const responsable = a.responsable || 'Sin clasificar';
    // La API envía la fecha de aviso como "fecha_Aviso" (DD/MM/AAAA)
    const fechaAviso = a.fechaAviso || a.fecha_Aviso || '';

    return {
      notificacion: a.notificacion,
      orden: a.orden,
      descripcion: a.descripcion,
      descripcion1: a.descripcion1,
      descripcion2: a.descripcion2,
      responsable,
      area: areaDe(responsable),
      fechaAviso,
      fechaISO: fechaAviso.split('/').reverse().join('-'),
      clasificacion: a.clasificacion || 'Sin dato',
      estadoFinal: estadoFinal(t?.atendido),
      estadoTiempo: t?.estadoTiempo || 'SIN DATOS DE TIEMPO',
      dias: t?.dias ?? null,
      estadoSAPOrden: t?.estadoSAPOrden ?? null,
      costoReal: t?.costoReal ?? null,
      fechaContab: t?.fechaContab ?? '',
      textoNotificacion: t?.textoNotificacion ?? ''
    };
  });
}

export async function consultarAvisos() {
  const [avisos, tiempos] = await Promise.allSettled([
    pedir('/api/iw28/consultar'),
    pedir('/api/avisos/estado-tiempo')
  ]);
  if (avisos.status === 'rejected') throw avisos.reason;
  if (tiempos.status === 'rejected') console.error(tiempos.reason);

  return {
    lista: unir(avisos.value.data, tiempos.value?.data || []),
    actualizado: avisos.value.lastUpdate,
    sinTiempo: tiempos.status === 'rejected'
  };
}

// ---------- Indicadores y gráficos ----------

const diasValidos = lista => lista.map(a => a.dias).filter(d => d !== null && d >= 0);

export function indicadores(lista) {
  const cerrados = lista.filter(a => a.estadoFinal === 'Aviso cerrado').length;
  const dias = diasValidos(lista);
  return {
    total: lista.length,
    cerrados,
    abiertos: lista.filter(a => a.estadoFinal === 'Aviso abierto').length,
    cierre: lista.length ? cerrados / lista.length * 100 : 0,
    promedio: dias.length ? dias.reduce((s, d) => s + d, 0) / dias.length : null
  };
}

// Días promedio por grupo; los grupos sin días notificados no salen
export function promedioPor(lista, campo) {
  const grupos = Map.groupBy(lista, campo);
  return [...grupos].map(([grupo, avisos]) => [grupo, indicadores(avisos).promedio]).filter(([, p]) => p !== null);
}

// Del año más reciente, desde enero: los meses sin avisos también se ven
export function porMes(lista) {
  const conFecha = lista.filter(a => a.fechaISO);
  if (!conFecha.length) return [];
  const ano = conFecha.map(a => a.fechaISO.slice(0, 4)).sort().at(-1);
  const delAno = conFecha.filter(a => a.fechaISO.startsWith(ano));
  const ultimo = Math.max(...delAno.map(a => Number(a.fechaISO.slice(5, 7))));

  return Array.from({ length: ultimo }, (_, i) => {
    const mes = `${ano}-${String(i + 1).padStart(2, '0')}`;
    const avisos = delAno.filter(a => a.fechaISO.startsWith(mes));
    const contar = estado => avisos.filter(a => a.estadoFinal === estado).length;
    return { mes, abiertos: contar('Aviso abierto'), cerrados: contar('Aviso cerrado'), revisar: contar('Revisar'), promedio: indicadores(avisos).promedio };
  });
}
