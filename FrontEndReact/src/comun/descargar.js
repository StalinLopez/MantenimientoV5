function guardar(contenido, nombre) {
  const enlace = document.createElement('a');
  enlace.href = URL.createObjectURL(contenido);
  enlace.download = nombre;
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(enlace.href), 1000);
}

// Un texto que empieza con = + - @ Excel lo ejecutaría como fórmula
const celda = v => typeof v === 'number' ? conComaExcel(v)
  : `"${String(v ?? '').replace(/^(?=[=+\-@\t])/, "'").replace(/"/g, '""')}"`;

const conComaExcel = v => String(v).replace('.', ',');

// CSV para Excel en español: punto y coma, coma decimal y BOM para las tildes
export function descargarCsv(nombre, titulos, filas) {
  const texto = [titulos, ...filas].map(f => f.map(celda).join(';')).join('\r\n');
  guardar(new Blob(['\ufeff' + texto], { type: 'text/csv;charset=utf-8' }), nombre);
}

export async function descargarExcel(nombre, hoja, titulos, filas) {
  const { default: escribir } = await import('write-excel-file/browser');
  const datos = [
    titulos.map(value => ({ value, fontWeight: 'bold' })),
    ...filas.map(f => f.map(v => v == null || v === '' ? null : { value: v }))
  ];
  guardar(await escribir(datos, { sheet: hoja, stickyRowsCount: 1 }).toBlob(), nombre);
}
