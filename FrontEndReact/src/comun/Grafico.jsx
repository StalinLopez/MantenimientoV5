import { useEffect, useRef } from 'react';
import Chart from 'chart.js/auto';
import { numero } from './formato.js';

Chart.defaults.font.family = "'Segoe UI', Arial, sans-serif";
Chart.defaults.color = '#55687e';
Chart.defaults.animation = false;
Chart.defaults.maintainAspectRatio = false;

export const COLORES = { azul: '#1680ea', verde: '#20a464', rojo: '#e5484d', vino: '#8c1a12', naranja: '#f58220', gris: '#98a2b3' };

// Escribe el valor junto a cada barra (o el total, si están apiladas)
const valores = {
  id: 'valores',
  afterDatasetsDraw(grafico) {
    const { ctx, options, data } = grafico;
    if (!options.plugins.valores?.ver) return;
    const horizontal = options.indexAxis === 'y';
    const apiladas = data.datasets.filter(d => d.type !== 'line');
    ctx.save();
    ctx.font = "600 11px 'Segoe UI', Arial, sans-serif";
    ctx.fillStyle = '#102945';
    ctx.textAlign = horizontal ? 'left' : 'center';
    ctx.textBaseline = horizontal ? 'middle' : 'bottom';
    data.labels.forEach((_, i) => {
      const total = apiladas.reduce((s, d) => s + (d.data[i] || 0), 0);
      if (!total) return;
      const eje = grafico.scales[horizontal ? 'x' : 'y'];
      const barra = grafico.getDatasetMeta(0).data[i];
      const punta = eje.getPixelForValue(total);
      const texto = numero(total, options.plugins.valores.decimales || 0);
      if (horizontal) ctx.fillText(texto, punta + 5, barra.y); else ctx.fillText(texto, barra.x, punta - 3);
    });
    ctx.restore();
  }
};
Chart.register(valores);

function Lienzo({ configuracion, alto, etiqueta }) {
  const ref = useRef(null);
  useEffect(() => {
    const grafico = new Chart(ref.current, configuracion);
    return () => grafico.destroy();
  }, [configuracion]);
  return <div className="relative" style={{ height: alto }}><canvas ref={ref} role="img" aria-label={etiqueta} /></div>;
}

const Vacio = ({ alto }) => <p className="grid place-items-center text-suave" style={{ height: alto }}>Sin datos para los filtros elegidos</p>;

// pares: [[texto, valor, color]]. La leyenda va en HTML: en el gráfico se cortan los textos largos.
export function Dona({ pares, etiqueta, alto = 170 }) {
  if (!pares.length) return <Vacio alto={alto} />;
  const total = pares.reduce((s, p) => s + p[1], 0);
  const cifra = valor => `${numero(valor)} (${numero(valor / total * 100, 1)} %)`;

  return <>
    <Lienzo alto={alto} etiqueta={etiqueta} configuracion={{
      type: 'doughnut',
      data: {
        labels: pares.map(p => p[0]),
        datasets: [{ data: pares.map(p => p[1]), backgroundColor: pares.map(p => p[2]), borderWidth: 0 }]
      },
      options: { cutout: '62%', plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => cifra(c.raw) } } } }
    }} />
    <ul className="mx-auto mt-4 max-w-md space-y-1 text-[12.5px]">
      {pares.map(([texto, valor, color]) => (
        <li key={texto} className="flex items-baseline gap-2">
          <span className="size-2.5 shrink-0 rounded-sm" style={{ backgroundColor: color }} />
          <span className="min-w-0 flex-1">{texto}</span>
          <span className="whitespace-nowrap text-suave tabular-nums">{cifra(valor)}</span>
        </li>
      ))}
    </ul>
  </>;
}

// series: [{ nombre, datos, color }]. meta: { valor, texto } dibuja una línea.
// Con muchas barras horizontales el gráfico crece y el panel se desplaza.
export function Barras({ textos, series, etiqueta, horizontal, decimales = 0, meta, alto = 250 }) {
  if (!textos.length) return <Vacio alto={alto} />;
  const altoReal = horizontal ? Math.max(alto, textos.length * 26 + 40) : alto;
  const linea = meta && { type: 'line', label: meta.texto, data: textos.map(() => meta.valor), borderColor: '#dc2626', borderDash: [5, 4], borderWidth: 1.5, pointRadius: 0 };
  const eje = { stacked: series.length > 1, beginAtZero: true, grace: '12%', grid: { color: '#e5edf6' }, ticks: { precision: decimales } };
  const categorias = { stacked: series.length > 1, grid: { display: false }, ticks: { autoSkip: !horizontal } };

  return (
    <div className="overflow-y-auto" style={{ height: alto }}>
      <Lienzo alto={altoReal} etiqueta={etiqueta} configuracion={{
        type: 'bar',
        data: {
          labels: textos,
          datasets: [
            ...series.map(s => ({ label: s.nombre, data: s.datos, backgroundColor: s.color, maxBarThickness: horizontal ? 18 : 46 })),
            ...(linea ? [linea] : [])
          ]
        },
        options: {
          indexAxis: horizontal ? 'y' : 'x',
          scales: horizontal ? { x: eje, y: categorias } : { x: categorias, y: eje },
          plugins: {
            legend: { display: series.length > 1 || Boolean(linea), align: 'start', labels: { boxWidth: 10 } },
            tooltip: { callbacks: { label: c => `${c.dataset.label}: ${numero(c.raw, decimales)}` } },
            valores: { ver: true, decimales }
          }
        }
      }} />
    </div>
  );
}
