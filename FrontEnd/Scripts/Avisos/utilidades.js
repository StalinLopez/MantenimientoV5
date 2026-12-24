// =========================================================
// ELEMENTOS HTML
// =========================================================

const monthFilter =
    document.getElementById("monthFilter");

const dayFilter =
    document.getElementById("dayFilter");

const classFilter =
    document.getElementById("classFilter");

const statusChecks =
    document.getElementById("statusChecks");

const timeChecks =
    document.getElementById("timeChecks");

const responsibleChecks =
    document.getElementById("responsibleChecks");

const btnRefresh =
    document.getElementById("btnRefresh");

const btnDownload =
    document.getElementById("btnDownload");

const lastUpdate =
    document.getElementById("lastUpdate");

const tbody =
    document.getElementById("tbody");


// =========================================================
// KPIs
// =========================================================

const kpiTotal =
    document.getElementById("kpiTotal");

const kpiClosed =
    document.getElementById("kpiClosed");

const kpiOpen =
    document.getElementById("kpiOpen");

const kpiPct =
    document.getElementById("kpiPct");

const kpiAvg =
    document.getElementById("kpiAvg");


// =========================================================
// CANVAS
// =========================================================

const pie =
    document.getElementById("pie");

const pieTiempo =
    document.getElementById("pieTiempo");

const resp =
    document.getElementById("resp");

const avgResp =
    document.getElementById("avgResp");

const month =
    document.getElementById("month");

const avgMonth =
    document.getElementById("avgMonth");


// =========================================================
// COLORES
// =========================================================

const COLORS = {

    blue: "#1496ef",

    green: "#20a464",

    red: "#e5484d",

    wine: "#8c1a12",

    orange: "#f58220",

    purple: "#7655c7",

    gray: "#98a2b3",

    yellow: "#f4c542",

    dark: "#344054"
};


// =========================================================
// UTILIDADES
// =========================================================

function safeText(value) {

    if (
        value === null ||
        value === undefined
    ) {

        return "";

    }

    return String(value);
}


// =========================================================
// CONVERTIR A NÚMERO VÁLIDO
// IMPORTANTE:
// null, undefined y "" NO se convierten en cero.
// =========================================================

function validNumber(value) {

    if (
        value === null ||
        value === undefined ||
        value === ""
    ) {

        return null;

    }

    const number =
        Number(value);

    if (
        !Number.isFinite(number)
    ) {

        return null;

    }

    return number;
}


function numberValue(value) {

    const number =
        validNumber(value);

    return number === null
        ? 0
        : number;
}


function uniqueValues(
    data,
    field
) {

    return [
        ...new Set(
            data
                .map(
                    item =>
                        safeText(
                            item[field]
                        ).trim()
                )
                .filter(Boolean)
        )
    ].sort(
        (a, b) =>
            a.localeCompare(
                b,
                "es"
            )
    );
}

function tieneOrden(valor) {
    return !["", "0", "0.0", "-"].includes(String(valor ?? "").trim());
}
// Cerrado = cerrado en SAP, o con la orden notificada o cerrada.
// Lo decide la API de estado de tiempo; sin esa respuesta no se puede saber.
function estadoFinalAviso(aviso) {
    if (typeof aviso.atendido !== "boolean") return "Revisar";
    return aviso.atendido ? "Aviso cerrado" : "Aviso abierto";
}
function normalizarAviso(aviso) {
    const puesto = String(aviso.ptoTrabajo ?? "").trim();
    const categorias = {E_MEC:"Mecánico", E_ELE:"Eléctrico", E_SOP:"Soplado", E_ACM:"Calidad", E_INS:"Infraestructura", E_AUT:"Automatización", E_IEF:"Instrumentación", E_OPE:"Operativo"};
    const categoria = Object.entries(categorias).find(([codigo, nombre]) => puesto.toUpperCase().includes(codigo) || puesto.toLowerCase() === nombre.toLowerCase());
    // La API envia la fecha de aviso como "fecha_Aviso" (DD/MM/AAAA)
    const fechaAviso = aviso.fechaAviso || aviso.fecha_Aviso || "";
    const fechaISO = fechaAviso.split("/").reverse().join("-");
    return {...aviso, fechaAviso, fechaISO, responsable: categoria?.[1] || aviso.responsable || puesto || "Sin clasificar", estadoFinal: estadoFinalAviso(aviso), estadoTiempo: aviso.estadoTiempo || "Sin dato", clasificacion: aviso.clasificacion || "Sin dato"};
}
