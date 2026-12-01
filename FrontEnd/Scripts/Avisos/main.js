// CONFIGURACION DE LAS API
const API_AVISOS = "https://mantenimiento-v5-eight.vercel.app/api/iw28/consultar";
const API_ESTADO_TIEMPO = "https://mantenimiento-v5-eight.vercel.app/api/avisos/estado-tiempo";

let DATA = [];
let cargando = false;

// CONSULTAR UNA API
async function consultarAPI(url) {
    const respuesta = await fetch(url, { cache: "no-store" });
    if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}: ${url}`);
    const json = await respuesta.json();
    if (json.ok === false || !Array.isArray(json.data)) {
        throw new Error(`Respuesta API invalida: ${url}`);
    }
    return json;
}

// RELACIONAR LAS RESPUESTAS POR NUMERO DE AVISO
function integrarEstadoTiempo(avisos, tiempos) {
    const mapa = new Map(tiempos.map(item => [String(item.notificacion ?? "").trim(), item]));
    let coincidencias = 0;
    const datos = avisos.map(aviso => {
        const clave = String(aviso.notificacion ?? "").trim();
        const tiempo = mapa.get(clave);
        if (clave && tiempo && String(aviso.orden ?? "").trim() === String(tiempo.orden ?? "").trim()) {
            coincidencias++;
            return normalizarAviso({
                ...aviso,
                estadoTiempo: tiempo.estadoTiempo || "SIN DATOS DE TIEMPO",
                horasPermitidas: tiempo.horasPermitidas ?? null,
                horasTranscurridas: tiempo.horasTranscurridas ?? null,
                dias: tiempo.dias ?? null,
                estadoSAPOrden: tiempo.estadoSAPOrden ?? null,
                costoReal: tiempo.costoReal ?? null,
                fechaContab: tiempo.fechaContab ?? "",
                textoNotificacion: tiempo.textoNotificacion ?? ""
            });
        }
        return normalizarAviso({ ...aviso, estadoTiempo: "SIN DATOS DE TIEMPO", dias: null, horasTranscurridas: null });
    });
    console.log("Avisos con informacion de tiempo:", coincidencias);
    console.log("Avisos sin coincidencia de tiempo:", avisos.length - coincidencias);
    return datos;
}

// ACTUALIZAR TODOS LOS COMPONENTES CON LOS MISMOS FILTROS
function renderDashboard() {
    const filtrados = getFilteredData();
    calcularIndicadores(filtrados);
    renderCharts(filtrados);
    renderTable(filtrados);
}

// CONSULTAR AMBAS API EN PARALELO
async function consultarAvisos() {
    if (cargando) return;
    cargando = true;
    btnRefresh.disabled = true;
    try {
        const [avisos, tiempos] = await Promise.allSettled([
            consultarAPI(API_AVISOS),
            consultarAPI(API_ESTADO_TIEMPO)
        ]);
        if (avisos.status === "rejected") throw avisos.reason;
        const disponible = tiempos.status === "fulfilled";
        if (!disponible) console.error("Error API Estado Tiempo:", tiempos.reason);
        DATA = integrarEstadoTiempo(avisos.value.data, disponible ? tiempos.value.data : []);
        lastUpdate.textContent = (avisos.value.lastUpdate || "Sin informacion") + (disponible ? "" : " | Estado tiempo no disponible");
        configureFilters();
        renderDashboard();
        console.log("Avisos cargados desde Neon:", DATA.length);
        if (disponible) console.table(tiempos.value.indicadores);
    } catch (error) {
        console.error("Error consultando avisos:", error);
        lastUpdate.textContent = "Error de consulta; datos anteriores si existen";
    } finally {
        cargando = false;
        btnRefresh.disabled = false;
    }
}

// EVENTOS DEL HTML
monthFilter.addEventListener("change", () => { configureDays(); renderDashboard(); });
dayFilter.addEventListener("change", renderDashboard);
classFilter.addEventListener("change", renderDashboard);
btnRefresh.addEventListener("click", consultarAvisos);
document.getElementById("btnReset").addEventListener("click", resetFilters);
btnDownload.addEventListener("click", downloadCSV);
let resizeTimer;
window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => renderCharts(getFilteredData()), 200);
});

// CONSULTA INICIAL Y ACTUALIZACION CADA MINUTO
consultarAvisos();
setInterval(consultarAvisos, 60000);
