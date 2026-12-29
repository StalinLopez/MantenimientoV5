// =====================================================
// ETIQUETAS CON LOS TOTALES POR ESTADO
// =====================================================
// Lo usan Control Órdenes, Control Avisos, Pendientes, WCM Preventivo y
// Metrología. Cuenta la lista que recibe: cada página le pasa lo ya filtrado.

// etiquetas: [{ texto, valor, decimales, tono, porcentaje, nota }]
//   nota: texto, o lista de textos y elementos (un enlace)
//   valor null = sin dato, se ve como raya
//   porcentaje: true = agrega qué parte del total (la primera etiqueta) es
function pintarResumenEstado(contenedor, etiquetas) {
  const formato = (v, decimales) => v.toLocaleString('es-EC', { minimumFractionDigits: decimales, maximumFractionDigits: decimales });
  const total = etiquetas[0].valor;

  contenedor.classList.add('resumen-estado');
  contenedor.replaceChildren(...etiquetas.map(({ texto, valor, decimales = 0, tono = '', porcentaje, nota }) => {
    const caja = document.createElement('div');
    caja.className = `resumen-etiqueta ${tono}`;
    const agregar = (tipo, contenido) => {
      const e = document.createElement(tipo);
      e.append(...[contenido].flat());
      caja.append(e);
    };
    agregar('span', texto);
    agregar('strong', valor == null ? '—' : formato(valor, decimales));
    if (porcentaje && total) agregar('em', `${formato(valor / total * 100, 1)} %`);
    if (nota) agregar('small', nota);
    return caja;
  }));
}

// Mismos estados que calcula la API de órdenes con el status de SAP:
//   cerrada = CTEC o CERR; notificada = trabajo terminado, sin cierre en SAP;
//   abierta = lo demás. Vencida = abierta y fuera del plazo.
function etiquetasOrdenes(ordenes, { vencida = o => o.estadoTiempo === 'VENCIDA', nota } = {}) {
  const contar = estado => ordenes.filter(o => o.estadoOrden === estado).length;
  const revisar = contar('REVISAR');
  return [
    { texto: 'Total órdenes', valor: ordenes.length, nota },
    { texto: 'Cerradas', valor: contar('ORDEN CERRADA'), tono: 'verde', porcentaje: true },
    { texto: 'Notificadas sin cerrar', valor: contar('ORDEN NOTIFICADA'), tono: 'azul', porcentaje: true },
    { texto: 'Abiertas', valor: contar('ORDEN ABIERTA'), tono: 'rojo', porcentaje: true },
    { texto: 'Abiertas vencidas', valor: ordenes.filter(o => o.estadoOrden === 'ORDEN ABIERTA' && vencida(o)).length, tono: 'naranja', porcentaje: true },
    ...(revisar ? [{ texto: 'Sin estado en SAP', valor: revisar, porcentaje: true }] : [])
  ];
}
