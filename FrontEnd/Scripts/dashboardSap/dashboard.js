"use strict";
// Dashboard independiente: solo lee JSON existentes, no modifica scripts SAP.
const URLS = {
    lineas: "../data/iw39_lineas.json", ordenes: "../data/iw39_actividad_pm_planes.json", avisos: "../data/avisos.json", programacion: "../data/programacion.json"
};
const $ = id => document.getElementById(id);
const fmt = n => new Intl.NumberFormat("es-EC").format(n);
const money = n => new Intl.NumberFormat("es-EC", {
    style: "currency", currency: "USD"
}).format(n);
const number = v => {
    if (v === null || v === undefined || v === "")
        return 0;
    if (typeof v === "number")
        return Number.isFinite(v) ? v : 0;
    let t = String(v).trim().replace(/[$\s]/g, "");
    if (t.includes(",") && t.includes(".")) {
        t = t.lastIndexOf(",") > t.lastIndexOf(".") ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
    }
    else if (t.includes(",")) {
        t = t.replace(",", ".");
    }
    const n = Number(t);
    return Number.isFinite(n) ? n : 0;
};
const str = v => String(v ?? "").trim();
const key = v => str(v).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
const field = (obj, names) => {
    if (!obj || typeof obj !== "object")
        return "";
    const keys = Object.keys(obj);
    for (const name of names) {
        const match = keys.find(k => key(k) === key(name));
        if (match && obj[match] !== null && obj[match] !== undefined && str(obj[match]) !== "")
            return obj[match];
    }
    return "";
};
const normalizeOrder = v => str(v).replace(/\.0$/, "").replace(/^0+(?=\d)/, "");
const date = v => {
    if (v === null || v === undefined || v === "")
        return null;
    if (typeof v === "number" && v > 20000 && v < 80000) {
        const d = new Date(Date.UTC(1899, 11, 30) + v * 86400000);
        return Number.isNaN(d.getTime()) ? null : d;
    }
    const s = str(v);
    let m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);
    if (m) {
        const d = new Date(Date.UTC(+m[3], +m[2] - 1, +m[1]));
        return d.getUTCFullYear() === +m[3] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[1] ? d : null;
    }
    m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) {
        const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
        return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? d : null;
    }
    return null;
};
const displayDate = d => d ? `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}` : "—";
const months = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
const state = v => {
    const s = str(v).toUpperCase();
    if (s.includes("CERRAD") || /\bCTEC\b/.test(s))
        return "cerrada";
    return "abierta";
};
let rows = [], sourceStatus = "", signature = "";
let indexes = {}, allIds = [], lastFiltered = [], renderToken = 0;
const DIMENSIONS = {
    anio: "_year", mes: "_month", clase: "_classOrder", tipo: "_activity", estado: "_estado", planm: "_planType"
};
const avisosOrder = ["orden", "orden de trabajo", "n orden", "nro orden", "numero orden", "numero de orden", "orden mantenimiento", "orden asociada", "orden sap", "orden_1"];
const avisosDesc = ["descripcion_1", "descripcion 1", "descripcion", "texto breve", "texto breve aviso", "descripcion aviso", "texto aviso"];
const avisosDate = ["fecha aviso", "fecha de aviso", "fecha creacion", "fecha de creacion", "fecha", "fecha aviso creado", "fecha de entrada", "fecha entrada"];
const progDate = ["fecha", "fecha programada", "fecha de programacion"];
const classFields = ["cl actividad pm", "cl.actividad pm", "clase actividad pm", "clase de actividad pm", "actividad pm", "tipo mantenimiento", "clasificacion mantenimiento"];
function build(orders, avisos, programacion) {
    const avisosMap = new Map();
    for (const a of avisos) {
        const order = normalizeOrder(field(a, avisosOrder));
        if (!order)
            continue;
        const d = date(field(a, avisosDate));
        const desc = str(field(a, avisosDesc));
        const cls = str(field(a, classFields));
        const old = avisosMap.get(order);
        if (!old || (!old.desc && desc) || (!old.d && d))
            avisosMap.set(order, {
                desc: desc || old?.desc || "", d: d || old?.d || null, cls: cls || old?.cls || ""
            });
    }
    const progMap = new Map();
    for (const p of programacion) {
        const order = normalizeOrder(field(p, ["orden", "orden #", "numero orden"]));
        const d = date(field(p, progDate));
        if (!order || !d)
            continue;
        const old = progMap.get(order);
        if (!old || d < old)
            progMap.set(order, d);
    }
    return orders.map(o => {
        const order = normalizeOrder(field(o, ["orden"]));
        const aviso = avisosMap.get(order);
        const prog = progMap.get(order);
        const ref = date(field(o, ["Fecha ref.", "fecha_ref", "fecha referencia", "fecha_referencia"]));
        const d = ref || prog || aviso?.d || null;
        return {
            ...o, _orden: order, _estado: state(field(o, ["estado_orden", "Estado orden", "Status sistema PLANNER", "status_sistema_planner"])), _descripcion: str(field(o, ["Texto breve", "texto_breve", "descripcion", "Descripción"])) || aviso?.desc || "", _linea: str(field(o, ["descripcion_linea", "descripcion_ubicacion", "descripcion_ubicacion_tecnica", "descripcion_area", "descripcion_c", "Descripción", "descripcion"])) || "", _fecha: d, _fechaOrigen: ref ? "IW39 · Fecha ref." : prog ? "Programación (provisional)" : aviso?.d ? "Aviso (provisional)" : "", _clase: str(field(o, ['cl_actividad_pm', ...classFields])) || aviso?.cls || "", _tipo: str(field(o, ["Tipo", "Tipo de mantenimiento", "Clase de orden", "Clase orden", "Tipo orden", "Clase de actividad PM"])), _clasificacion: str(field(o, ["CLASIFICACION", "Clasificación", "Clasificacion", "clasificacion"])) || (({
                100: 'AUTÓNOMO', 101: 'AUTÓNOMO', 102: 'AUTÓNOMO', 103: 'MECÁNICO', 104: 'ELÉCTRICO', 105: 'TERMOGRAFÍA', 106: 'ANÁLISIS DE LUBRICANTES', 107: 'ANÁLISIS VIBRACIONES', 108: 'SERVICIO MAYOR', 110: 'CORRECTIVO PROGRAMADO', 111: 'CORRECTIVO EMERGENTE', 117: 'CORRECTIVO EMERGENTE', 119: 'NO CLASIFICADO'
            })[str(field(o, ['cl_actividad_pm', 'Cl.actividad PM']))] || 'Sin clasificar'), _tieneFechaRef: !!ref
        };
    });
}
let modes = new Set(['autonomo', 'preventivo']);
const currentGoal = () => modes.has('todas') ? null : (modes.has('autonomo') && modes.has('preventivo') ? 57 : modes.has('preventivo') ? 55 : 60);
const modeLabel = () => modes.has('todas') ? 'Todas las órdenes IW39' : modes.size === 2 ? 'Mantenimiento Autónomo + Preventivo' : modes.has('preventivo') ? 'Mantenimiento Preventivo' : 'Mantenimiento Autónomo';
const clsOrder = x => str(field(x, ['Clase de orden', 'Clase orden', 'clase_orden', 'Clase']));
const typ = x => str(field(x, ['cl_actividad_pm', 'Cl.actividad PM', 'cl actividad pm', 'Actividad PM', 'Tipo', 'Tipo mantenimiento', 'Tipo de mantenimiento'])) || x._clase;
const statusRaw = x => str(field(x, ['Status sistema PLANNER', 'estado_orden']));
// La clasificación proviene EXCLUSIVAMENTE de Cl.actividad PM, no de ZM01/ZM06.
const activityCode = x => str(field(x, ['cl_actividad_pm', 'Cl.actividad PM', 'cl actividad pm', 'clase_actividad', 'clase_actividad_pm', 'codigo_actividad_pm', 'cod_actividad_pm']));
const activityDescription = x => str(field(x, ['descripcion_actividad_pm', 'descripcion_cl_actividad_pm', 'texto_actividad_pm', 'actividad_pm_descripcion', 'tipo_mantenimiento', 'Tipo de mantenimiento'])) || x._clase;
function kind(x) {
    const raw = activityCode(x), desc = activityDescription(x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
    const code = (raw.match(/\b(1\d{2})\b/) || [])[1] || '';
    if (['100', '101', '102'].includes(code))
        return 'autonomo';
    if (['103', '104'].includes(code))
        return 'preventivo';
    // 105 y 106 aparecen con descripciones diferentes: se conserva como predictivo si el texto lo confirma.
    if (/AUTONOM/.test(desc))
        return 'autonomo';
    if (/MECANIC|ELECTRIC/.test(desc))
        return 'preventivo';
    if (/PREDICT|TERMOGRAF|LUBRICAN|VIBRACION/.test(desc))
        return 'predictivo';
    if (/CORRECTIV/.test(desc))
        return 'correctivo';
    if (/SERVICIO MAYOR/.test(desc))
        return 'servicio-mayor';
    return 'sin-clasificar';
}
// Segmentadores multiselección: selección OR dentro de un filtro, AND entre filtros.
const selected = Object.fromEntries(Object.keys(DIMENSIONS).map(id => [id, new Set()]));
function indexData() {
    indexes = {};
    allIds = rows.map((_, i) => i);
    for (const dim of ['mode', ...Object.keys(DIMENSIONS)]) {
        const attr = dim === 'mode' ? '_kind' : DIMENSIONS[dim];
        const map = new Map();
        rows.forEach((r, i) => {
            const value = r[attr] || '';
            if (!map.has(value))
                map.set(value, []);
            map.get(value).push(i);
        });
        indexes[dim] = map;
    }
}
function intersectSorted(a, b) {
    const out = [];
    let i = 0, j = 0;
    while (i < a.length && j < b.length) {
        if (a[i] === b[j]) {
            out.push(a[i]);
            i++;
            j++;
        }
        else if (a[i] < b[j])
            i++;
        else
            j++;
    }
    return out;
}
function unionSorted(lists) {
    const result = new Set();
    for (const list of lists)
        for (const i of list)
            result.add(i);
    return [...result].sort((a, b) => a - b);
}
function getIds(except = '') {
    const lists = [];
    if (!modes.has('todas'))
        lists.push(unionSorted([...modes].map(m => indexes.mode.get(m) || [])));
    for (const id of Object.keys(DIMENSIONS)) {
        if (id === except || !selected[id].size)
            continue;
        lists.push(unionSorted([...selected[id]].map(v => indexes[id].get(v) || [])));
    }
    lists.sort((a, b) => a.length - b.length);
    let result = lists.length ? lists[0] : allIds;
    for (let i = 1; i < lists.length && result.length; i++)
        result = intersectSorted(result, lists[i]);
    return result;
}
function updateSlicers() {
    for (const [id, attr] of Object.entries(DIMENSIONS)) {
        const counts = new Map();
        for (const i of getIds(id)) {
            const v = rows[i][attr] || '';
            counts.set(v, (counts.get(v) || 0) + 1);
        }
        const keys = new Set([...counts.keys(), ...selected[id]]);
        const values = [...keys].sort((a, b) => id === 'anio' ? Number(b) - Number(a) : id === 'mes' ? months.indexOf(a) - months.indexOf(b) : a.localeCompare(b, 'es'));
        const host = document.querySelector('[data-slicer="' + id + '"]');
        if (!host)
            continue;
        const list = host.querySelector('.slicer-options');
        const fragment = document.createDocumentFragment();
        for (const v of values) {
            if (!v && id !== 'planm')
                continue;
            const n = counts.get(v) || 0;
            const label = document.createElement('label');
            label.className = 'slicer-option' + (!n ? ' unavailable' : '');
            const input = document.createElement('input');
            input.type = 'checkbox';
            input.checked = selected[id].has(v);
            input.disabled = !n && !input.checked;
            input.dataset.value = v;
            const text = document.createElement('span');
            text.className = 'option-name';
            text.textContent = v || 'Sin dato';
            const count = document.createElement('small');
            count.className = 'option-count';
            count.textContent = fmt(n);
            label.append(input, text, count);
            fragment.append(label);
        }
        list.replaceChildren(fragment);
        const title = host.querySelector('.slicer-trigger');
        const size = selected[id].size;
        title.textContent = size === 0 ? 'Todos ▾' : size === 1 ? ([...selected[id]][0] || 'Sin dato') + ' ▾' : size + ' seleccionados ▾';
        title.title = size ? [...selected[id]].map(v => v || 'Sin dato').join(', ') : 'Todos';
    }
}
function filters() {
    updateSlicers();
}
function setupSlicers() {
    document.querySelectorAll('[data-slicer]').forEach(host => {
        const id = host.dataset.slicer;
        host.querySelector('.slicer-trigger').addEventListener('click', e => {
            e.stopPropagation();
            const open = host.classList.contains('open');
            document.querySelectorAll('[data-slicer]').forEach(h => h.classList.remove('open'));
            host.classList.toggle('open', !open);
        });
        host.querySelector('.slicer-options').addEventListener('change', e => {
            if (e.target.type !== 'checkbox')
                return;
            const v = e.target.dataset.value;
            if (e.target.checked)
                selected[id].add(v);
            else
                selected[id].delete(v);
            scheduleRender(true);
        });
        host.querySelector('.slicer-clear').addEventListener('click', () => {
            selected[id].clear();
            scheduleRender(true);
        });
        host.querySelector('.slicer-search').addEventListener('input', e => {
            const term = e.target.value.toLocaleLowerCase('es');
            host.querySelectorAll('.slicer-option').forEach(o => {
                o.hidden = !o.textContent.toLocaleLowerCase('es').includes(term);
            });
        });
    });
    document.addEventListener('click', e => {
        if (!e.target.closest('[data-slicer]'))
            document.querySelectorAll('[data-slicer]').forEach(h => h.classList.remove('open'));
    });
}
function donut(id, entries, subtitle) {
    const el = $(id);
    el.replaceChildren();
    const total = entries.reduce((a, x) => a + x[1], 0);
    if (!total) {
        el.innerHTML = '<p class="empty">Sin datos para esta selección.</p>';
        return;
    }
    const palette = ['#182ea8', '#1595ff', '#f59e0b', '#16a36e', '#ef4444', '#94a3b8'];
    let start = 0;
    const stops = [];
    entries.forEach((x, i) => {
        const end = start + 100 * x[1] / total;
        stops.push(`${palette[i % palette.length]} ${start}% ${end}%`);
        start = end;
    });
    const wrap = document.createElement('div');
    wrap.className = 'donut-wrap';
    const ring = document.createElement('div');
    ring.className = 'donut';
    ring.style.background = `conic-gradient(${stops.join(',')})`;
    const center = document.createElement('div');
    center.className = 'donut-center';
    center.innerHTML = `<b>${fmt(total)}</b><small>${subtitle}</small>`;
    ring.append(center);
    const legend = document.createElement('div');
    legend.className = 'donut-legend';
    entries.forEach((x, i) => {
        const line = document.createElement('div');
        const pct = total ? 100 * x[1] / total : 0;
        line.innerHTML = `<i style="background:${palette[i % palette.length]}"></i><span></span><b>${pct.toFixed(1)} %</b>`;
        line.querySelector('span').textContent = `${x[0]} · ${fmt(x[1])}`;
        legend.append(line);
    });
    wrap.append(ring, legend);
    el.append(wrap);
}
function horiz(id, items) {
    const root = $(id);
    root.replaceChildren();
    if (!items.length) {
        const msg = document.createElement('p');
        msg.className = 'empty';
        msg.textContent = 'No hay líneas o áreas para la selección.';
        root.append(msg);
        return;
    }
    const legend = document.createElement('div');
    legend.className = 'status-legend';
    legend.innerHTML = '<span><i class="status-dot status-closed"></i>Cerradas</span><span><i class="status-dot status-open"></i>Abiertas</span>';
    root.append(legend);
    const list = document.createElement('div');
    list.className = 'line-status-list';
    const frag = document.createDocumentFragment();
    for (const x of items) {
        const closed = x.total ? 100 * x.closed / x.total : 0, opened = x.total ? 100 * (x.total - x.closed) / x.total : 0;
        const row = document.createElement('div');
        row.className = 'line-status-row';
        const name = document.createElement('div');
        name.className = 'line-status-name';
        name.textContent = x.label;
        name.title = x.label + ' · ' + fmt(x.total) + ' órdenes';
        const bars = document.createElement('div');
        bars.className = 'line-status-bars';
        for (const [label, pct, klass, count] of [['Cerradas', closed, 'status-closed', x.closed], ['Abiertas', opened, 'status-open', x.total - x.closed]]) {
            const item = document.createElement('div');
            item.className = 'line-status-item';
            const track = document.createElement('div');
            track.className = 'line-status-track';
            const fill = document.createElement('div');
            fill.className = 'line-status-fill ' + klass;
            fill.style.width = pct + '%';
            track.title = label + ': ' + fmt(count) + ' órdenes (' + pct.toFixed(1) + ' %)';
            track.append(fill);
            const value = document.createElement('b');
            value.textContent = pct.toFixed(1) + ' %';
            item.append(track, value);
            bars.append(item);
        }
        row.append(name, bars);
        frag.append(row);
    }
    list.append(frag);
    root.append(list);
}
function render() {
    const token = ++renderToken;
    const q = $('buscar').value.trim();
    const ids = getIds();
    const data = [];
    for (const i of ids) {
        const x = rows[i];
        if (!q || x._orden.includes(q))
            data.push(x);
    }
    lastFiltered = data;
    let closed = 0, plan = 0, real = 0;
    const classMap = new Map(), desc = new Map();
    const buckets = Array.from({
        length: 12
    }, () => ({
        total: 0, closed: 0
    }));
    const chosenYear = selected.anio.size === 1 ? [...selected.anio][0] : '';
    let maxYear = 0;
    for (const x of data) {
        const isClosed = x._estado === 'cerrada';
        if (isClosed)
            closed++;
        plan += x._planCost;
        real += x._realCost;
        const c = x._clasificacion || 'Sin clasificar';
        classMap.set(c, (classMap.get(c) || 0) + 1);
        const d = x._linea || 'Sin línea / área';
        let o = desc.get(d);
        if (!o) {
            o = {
                label: d, total: 0, closed: 0
            };
            desc.set(d, o);
        }
        o.total++;
        if (isClosed)
            o.closed++;
        if (x._year) {
            const y = Number(x._year);
            if (y > maxYear)
                maxYear = y;
        }
    }
    const selectedYear = chosenYear ? Number(chosenYear) : maxYear || new Date().getFullYear();
    for (const x of data) {
        if (x._fecha && Number(x._year) === selectedYear) {
            const b = buckets[x._fecha.getUTCMonth()];
            b.total++;
            if (x._estado === 'cerrada')
                b.closed++;
        }
    }
    const opened = data.length - closed;
    $('total').textContent = fmt(data.length);
    $('cerradas').textContent = fmt(closed);
    $('abiertas').textContent = fmt(opened);
    $('cierre').textContent = data.length ? (100 * closed / data.length).toFixed(1) + ' %' : '—';
    $('plan').textContent = money(plan);
    $('real').textContent = money(real);
    donut('generalChart', [['Cerradas', closed], ['Abiertas', opened]], 'órdenes');
    donut('classificationChart', [...classMap].sort((a, b) => b[1] - a[1]).slice(0, 6), 'clasificación');
    horiz('descriptionChart', [...desc.values()].sort((a, b) => b.total - a.total));
    monthlyFast(buckets, selectedYear);
    const body = $('filas');
    const fragment = document.createDocumentFragment();
    for (const x of data.slice(0, 80)) {
        const tr = document.createElement('tr');
        for (const value of [x._orden, x._descripcion || '—', x._classOrder || '—', x._activity || '—', x._clasificacion || '—', x._rawStatus || '—', x._estado, displayDate(x._fecha), money(x._planCost), money(x._realCost)]) {
            const td = document.createElement('td');
            td.textContent = value;
            td.title = value;
            tr.append(td);
        }
        fragment.append(tr);
    }
    body.replaceChildren(fragment);
    $('cantidad').textContent = `${fmt(data.length)} órdenes · primeras ${Math.min(data.length, 80)} visibles`;
    $('validation').textContent = `Vista ${modeLabel()} · ${fmt(rows.length)} órdenes IW39 · ${fmt(rows.filter(x => x._kind === 'sin-clasificar').length)} sin actividad PM identificable · Segmentadores relacionados (estilo Power BI). Cierre técnico: cerradas / total.`;
}
function monthlyFast(buckets, year) {
    const root = $('monthlyChart');
    root.replaceChildren();
    const goal = currentGoal();
    const badge = $('goalBadge');
    if (badge)
        badge.textContent = goal === null ? 'Sin meta conjunta' : 'Meta ' + goal + ' %';
    const legend = document.createElement('div');
    legend.className = 'status-legend';
    legend.innerHTML = '<span><i class="status-dot status-closed"></i>Cerradas</span><span><i class="status-dot status-open"></i>Abiertas</span>';
    root.append(legend);
    const chart = document.createElement('div');
    chart.className = 'monthly monthly-double';
    const grid = document.createElement('div');
    grid.className = 'monthly-grid';
    if (goal !== null) {
        grid.style.height = goal + '%';
        const txt = document.createElement('span');
        txt.className = 'goal-label';
        txt.textContent = 'META ' + goal + ' %';
        grid.append(txt);
    }
    else
        grid.style.display = 'none';
    chart.append(grid);
    for (let i = 0; i < 12; i++) {
        const b = buckets[i], closed = b.total ? 100 * b.closed / b.total : 0, opened = b.total ? 100 * (b.total - b.closed) / b.total : 0;
        const col = document.createElement('div');
        col.className = 'month-col';
        const values = document.createElement('strong');
        values.className = 'month-pct-pair';
        values.textContent = b.total ? closed.toFixed(1) + '% / ' + opened.toFixed(1) + '%' : '—';
        values.title = 'Cerradas / Abiertas';
        const plot = document.createElement('div');
        plot.className = 'month-plot month-plot-double';
        for (const [label, pct, klass, count] of [['Cerradas', closed, 'status-closed', b.closed], ['Abiertas', opened, 'status-open', b.total - b.closed]]) {
            const bar = document.createElement('div');
            bar.className = 'month-bar ' + klass;
            bar.style.height = pct + '%';
            bar.title = months[i] + ' · ' + label + ': ' + fmt(count) + ' órdenes (' + pct.toFixed(1) + ' %)';
            plot.append(bar);
        }
        const label = document.createElement('span');
        label.textContent = months[i];
        col.append(values, plot, label);
        chart.append(col);
    }
    root.append(chart);
    const caption = document.createElement('p');
    caption.className = 'hint';
    caption.textContent = 'Año ' + year + '. Valores superiores: % cerradas / % abiertas. Cada porcentaje se calcula sobre las órdenes del mes. La meta corresponde al cierre técnico.';
    root.append(caption);
}
function scheduleRender(updateFilters = true) {
    const t = ++renderToken;
    requestAnimationFrame(() => {
        if (t !== renderToken)
            return;
        if (updateFilters)
            updateSlicers();
        render();
    });
}
async function read(url) {
    const res = await fetch(url + '?t=' + Date.now(), {
        cache: 'no-store'
    });
    if (!res.ok)
        throw Error('HTTP ' + res.status);
    const json = await res.json();
    return {
        data: Array.isArray(json) ? json : Array.isArray(json.data) ? json.data : [], update: json.ultima_actualizacion || '', raw: json
    };
}
async function load(force = false) {
    try {
        const results = await Promise.allSettled([read(URLS.ordenes), read(URLS.avisos), read(URLS.programacion), read(URLS.lineas)]);
        if (results[0].status !== 'fulfilled')
            throw Error('No se pudo leer iw39_actividad_pm_planes.json');
        const orders = results[0].value;
        const avisos = results[1].status === 'fulfilled' ? results[1].value.data : [];
        const prog = results[2].status === 'fulfilled' ? results[2].value.data : [];
        const sig = JSON.stringify([orders.update, orders.data.length, orders.data[0]?.cl_actividad_pm, avisos.length, prog.length, results[3].status === 'fulfilled' ? results[3].value.raw?.cantidad : 0]);
        if (force || sig !== signature) {
            signature = sig;
            rows = build(orders.data, avisos, prog);
            const rawLineas = results[3].status === 'fulfilled' ? results[3].value.raw : null;
            const lineas = rawLineas?.data && !Array.isArray(rawLineas.data) ? rawLineas.data : {};
            for (const x of rows) {
                x._linea = str(lineas[x._orden] || x._linea || '');
            }
            for (const x of rows) {
                x._kind = kind(x);
                x._planRaw = str(field(x, ['plan_mant_prev', 'Plan mant.prev.', 'Plan mant.pre', 'Plan mant. pre', 'Plan mant.prev', 'Plan mantenimiento preventivo', 'plan_mant_pre', 'plan_mant_prev', 'plan_mantenimiento', 'Plan mant.pre.']));
                x._planType = x._planRaw ? 'Preventivo (con plan)' : 'Correctivo (sin plan)';
                x._classOrder = clsOrder(x);
                x._activity = typ(x);
                x._rawStatus = statusRaw(x);
                x._planCost = number(field(x, ['total_costes_plan', 'TotalCostesPlan', 'Total costes plan', 'totalcostesplan', 'coste_planificado']));
                x._realCost = number(field(x, ['costes_totales_reales', 'Cst.tot.reales', 'cst_tot_reales', 'csttotreales', 'coste_real']));
                x._year = x._fecha ? String(x._fecha.getUTCFullYear()) : '';
                x._month = x._fecha ? months[x._fecha.getUTCMonth()] : '';
            }
            indexData();
            filters();
            render();
        }
        $('status').textContent = `IW39: ${fmt(rows.length)} órdenes · Actividad PM recibida: ${fmt(rows.filter(x => activityCode(x)).length)} · Autónomo: ${fmt(rows.filter(x => x._kind === 'autonomo').length)} · Preventivo: ${fmt(rows.filter(x => x._kind === 'preventivo').length)} · Con actividad PM clasificada: ${fmt(rows.filter(x => x._kind !== 'sin-clasificar').length)} · Avisos: ${fmt(avisos.length)} · Programación: ${fmt(prog.length)} · JSON IW39: ${orders.update || "sin fecha registrada"} · Consultado: ${new Date().toLocaleTimeString('es-EC')}`;
    }
    catch (e) {
        $('status').textContent = 'Error de lectura: ' + e.message;
        console.error(e);
    }
}
setupSlicers();
document.querySelectorAll('.tab').forEach(b => {
    const active = modes.has(b.dataset.mode);
    b.classList.toggle('active', active);
    b.setAttribute('aria-pressed', String(active));
});
let searchTimer;
$('buscar').addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => scheduleRender(false), 260);
});
$('actualizar').addEventListener('click', actualizarDesdeBoton);
$('limpiar').addEventListener('click', () => {
    for (const id of Object.keys(selected))
        selected[id].clear();
    $('buscar').value = '';
    scheduleRender(true);
});
document.querySelectorAll('.tab').forEach(t => t.addEventListener('click', () => {
    const value = t.dataset.mode;
    if (value === 'todas') {
        modes = new Set(['todas']);
    }
    else {
        if (modes.has('todas'))
            modes.clear();
        if (modes.has(value)) {
            if (modes.size > 1)
                modes.delete(value);
        }
        else
            modes.add(value);
    }
    document.querySelectorAll('.tab').forEach(b => {
        const active = modes.has(b.dataset.mode);
        b.classList.toggle('active', active);
        b.setAttribute('aria-pressed', String(active));
    });
    scheduleRender(true);
}));
load(true);
setInterval(() => {
    if (!document.hidden)
        load();
}, 60000);
// Integración opcional con el ejecutador IW39 de esta PC.
// El servicio solo escucha en 127.0.0.1 y exige un código temporal.
const IW39_LOCAL = 'http://127.0.0.1:8765';
const IW39_TOKEN_KEY = 'iw39_local_token';
const waitIW39 = ms => new Promise(resolve => setTimeout(resolve, ms));
async function requestIW39(path, options = {}) {
    const token = sessionStorage.getItem(IW39_TOKEN_KEY) || '';
    const response = await fetch(IW39_LOCAL + path, {
        ...options, headers: {
            'X-IW39-Token': token, ...(options.headers || {})
        }, cache: 'no-store', signal: AbortSignal.timeout(12000)
    });
    const result = await response.json();
    if (!response.ok)
        throw Error(result.error || 'Error ' + response.status);
    return result;
}
async function actualizarDesdeBoton() {
    const btn = $('actualizar');
    if (btn.disabled)
        return;
    btn.disabled = true;
    const label = btn.textContent;
    try {
        btn.textContent = 'Conectando…';
        let estado;
        try {
            estado = await requestIW39('/health');
        }
        catch (err) {
            if (err.message.includes('Failed to fetch') || err.name === 'TimeoutError' || err.message.includes('NetworkError')) {
                await load(true);
                alert('Se recargaron los datos publicados en GitHub. Para descargar IW39 desde SAP, inicia primero el servicio local ACTUALIZAR_DESDE_WEB.cmd en esta computadora.');
                return;
            }
            if (err.message.includes('autorización') || err.message.includes('autorizacion') || err.message.includes('401')) {
                const token = prompt('Ingresa el código de autorización mostrado en la ventana del actualizador local:');
                if (!token) {
                    await load(true);
                    return;
                }
                sessionStorage.setItem(IW39_TOKEN_KEY, token.trim());
                estado = await requestIW39('/health');
            }
            else
                throw err;
        }
        if (!confirm('¿Ejecutar IW39 en SAP y publicar los JSON nuevos en GitHub? El proceso puede tardar varios minutos.')) {
            await load(true);
            return;
        }
        const job = await requestIW39('/run', {
            method: 'POST'
        });
        btn.textContent = 'IW39 ejecutándose…';
        let finished = false;
        for (let n = 0; n < 720; n++) {
            await waitIW39(5000);
            const progress = await requestIW39('/status');
            if (progress.state === 'success') {
                finished = true;
                break;
            }
            if (progress.state === 'error')
                throw Error(progress.error || 'Falló el ejecutador IW39');
        }
        if (!finished)
            throw Error('El proceso sigue ejecutándose. Revisa la ventana del servicio local.');
        await waitIW39(10000);
        await load(true);
        alert('Actualización IW39 terminada. Se recargaron los datos disponibles en GitHub.');
    }
    catch (err) {
        if (/autorizaci[oó]n|401/.test(err.message)) {
            sessionStorage.removeItem(IW39_TOKEN_KEY);
            alert('Código de autorización incorrecto. Vuelve a presionar Actualizar e ingresa el código de la ventana local.');
        }
        else
            alert('No se pudo completar la actualización desde SAP: ' + err.message);
        await load(true);
    }
    finally {
        btn.disabled = false;
        btn.textContent = label;
    }
}
