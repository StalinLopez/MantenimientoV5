// Calcula indicadores de los registros filtrados; no consulta la API.
function calcularIndicadores(datos) {
    const totalAvisos = datos.length;
    const avisosCerrados = datos.filter(a =>
    String(a.estadoSAPOrden ?? "").toUpperCase().includes("CTEC")).length;
    const avisosAbiertos = datos.filter(a =>
    !String(a.estadoSAPOrden ?? "").toUpperCase().includes("CTEC")).length;
    const porcentajeCierre = totalAvisos ? avisosCerrados / totalAvisos * 100 : 0;
    const dias = datos.map(a => validNumber(a.dias)).filter(v => v !== null && v >= 0);
    const promedio = dias.length ? dias.reduce((s,v) => s+v,0)/dias.length : null;
    kpiTotal.textContent = totalAvisos.toLocaleString("es-EC");
    kpiOpen.textContent = avisosAbiertos.toLocaleString("es-EC");
    kpiClosed.textContent = avisosCerrados.toLocaleString("es-EC");
    kpiPct.textContent = porcentajeCierre.toFixed(1) + "%";
    kpiAvg.textContent = promedio === null ? "—" : promedio.toFixed(1);
    console.table({totalAvisos, avisosAbiertos, avisosCerrados, porcentajeCierre, promedio});
    return {totalAvisos, avisosAbiertos, avisosCerrados, porcentajeCierre, promedio};
}
