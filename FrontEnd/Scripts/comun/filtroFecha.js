// =====================================================
// FILTRO DE FECHA: UN MES, TODOS LOS MESES O UN DIA
// =====================================================
// Lo usan Control Avisos, Control Órdenes y Pendientes. Las fechas son
// textos AAAA-MM-DD; las filas sin fecha solo se ven sin mes ni día.

function crearFiltroFecha({ mes, dia, alCambiar }) {
  let diaElegido = '';

  const quitar = document.createElement('button');
  quitar.type = 'button';
  quitar.className = 'quitar-dia';
  quitar.textContent = 'Quitar día';
  quitar.hidden = true;
  dia.after(quitar);

  const nombreMes = m => {
    const t = new Date(`${m}-01T12:00:00`).toLocaleDateString('es-EC', { month: 'long', year: 'numeric' }).replace(' de ', ' ');
    return t[0].toUpperCase() + t.slice(1);
  };

  function ponerDia(valor) {
    diaElegido = valor;
    dia.value = valor;
    quitar.hidden = !valor;
  }

  mes.addEventListener('change', () => { ponerDia(''); alCambiar(); });
  quitar.addEventListener('click', () => { ponerDia(''); alCambiar(); });
  dia.addEventListener('change', () => {
    if (!dia.validity.valid) return;   // fecha a medio escribir
    ponerDia(dia.value);
    if (diaElegido) mes.value = [...mes.options].some(o => o.value === diaElegido.slice(0, 7)) ? diaElegido.slice(0, 7) : '';
    alCambiar();
  });

  return {
    // Llena los meses con los que hay en los datos y conserva lo elegido
    actualizar(fechas) {
      const elegido = mes.value;
      const meses = [...new Set(fechas.filter(Boolean).map(f => f.slice(0, 7)))].sort().reverse();
      mes.replaceChildren(new Option('Todos los meses', ''), ...meses.map(m => new Option(nombreMes(m), m)));
      mes.value = meses.includes(elegido) ? elegido : '';
    },
    acepta: fecha => diaElegido ? fecha === diaElegido : !mes.value || (fecha || '').startsWith(mes.value),
    limpiar() { mes.value = ''; ponerDia(''); }
  };
}
