// Etiquetas con los totales de los avisos filtrados; no consulta la API.
function pintarTotales(datos) {
    const contar = condicion => datos.filter(condicion).length;
    const dias = datos.map(a => validNumber(a.dias)).filter(v => v !== null && v >= 0);
    const promedio = dias.length ? dias.reduce((s, v) => s + v, 0) / dias.length : null;
    const revisar = contar(a => a.estadoFinal === "Revisar");

    pintarResumenEstado(document.getElementById("resumenEstado"), [
        { texto: "Total avisos", valor: datos.length },
        { texto: "Cerrados", valor: contar(a => a.estadoFinal === "Aviso cerrado"), tono: "verde", porcentaje: true },
        { texto: "Abiertos", valor: contar(a => a.estadoFinal === "Aviso abierto"), tono: "rojo", porcentaje: true },
        { texto: "Abiertos vencidos", valor: contar(a => a.estadoFinal === "Aviso abierto" && a.estadoTiempo === "VENCIDO"), tono: "naranja", porcentaje: true },
        ...(revisar ? [{ texto: "Por revisar", valor: revisar, porcentaje: true }] : []),
        { texto: "Promedio días notificación", valor: promedio, decimales: 1 }
    ]);
}
