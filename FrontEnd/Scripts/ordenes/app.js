(() => {

    'use strict';

    // =====================================================
    // 1. CONFIGURACIÓN DE LA API
    // =====================================================

    const API = 'https://mantenimiento-v5-five.vercel.app/api/ordenes/consultar';

    const API_ACTIVIDADES = 'https://mantenimiento-v5-five.vercel.app/api/iw49n/consultar';

    
    const $ = id => document.getElementById(id);


    // =====================================================
    // 2. FORMATOS DE NÚMEROS Y MONEDA
    // =====================================================

    const nf = new Intl.NumberFormat('es-EC');

    const money = new Intl.NumberFormat('es-EC', {
        style: 'currency',
        currency: 'USD'
    });


    const fmt = v => v == null
        ? '—'
        : money.format(v);


    const date = v => v
        ? v.split('-').reverse().join('/')
        : '—';


    const month = v => v
        ? v.slice(0, 7)
        : '';


    // =====================================================
    // 3. CALCULAR PROMEDIO DE DÍAS
    // =====================================================

    const avg = rows => {

        const a = rows
            .map(x => x.dias)
            .filter(x => Number.isFinite(x) && x >= 0);

        return a.length
            ? a.reduce((s, x) => s + x, 0) / a.length
            : null;

    };


    // =====================================================
    // 4. COLORES DE LOS ESTADOS
    // =====================================================

    const colors = {

        'ORDEN CERRADA': '#16a34a',

        'ORDEN ABIERTA': '#ef4444',

        'DENTRO DE TIEMPO': '#16a34a',

        'FUERA DE TIEMPO': '#ef4444',

        'POR NOTIFICAR': '#f97316',

        'REVISAR': '#94a3b8'

    };


    // =====================================================
    // 5. VARIABLES GLOBALES
    // =====================================================

    let data = [];

    let filtered = [];

    let page = 1;

    let busy = false;


    // REGISTROS POR PÁGINA

    const size = 100;


    // ALMACENAMIENTO DE GRÁFICOS

    const charts = {};


    // =====================================================
    // 6. GENERAR OPCIONES DE LOS FILTROS
    // =====================================================

    function options(id, values, label) {

        const el = $(id);

        const old = el.value;


        el.replaceChildren(
            new Option(label, '')
        );


        values.forEach(v => {

            el.add(
                new Option(v, v)
            );

        });


        if (values.includes(old)) {

            el.value = old;

        }

    }


    // =====================================================
    // 7. OBTENER VALORES ÚNICOS
    // =====================================================

    function unique(rows, fn) {

        return [
            ...new Set(
                rows
                    .map(fn)
                    .filter(Boolean)
            )
        ].sort();

    }


    // =====================================================
    // 8. CONFIGURAR FILTRO DE DÍAS
    // =====================================================

    function days() {

        options(

            'filtroDia',

            unique(

                data.filter(x =>

                    !$('filtroMes').value ||

                    month(x.fechaPlanilla) ===
                    $('filtroMes').value

                ),

                x => x.fechaPlanilla

            ),

            'Todos los días'

        );

    }


    // =====================================================
    // 9. CONFIGURAR FILTROS GENERALES
    // =====================================================

    function filters() {

        // FILTRO DE MES

        options(

            'filtroMes',

            unique(
                data,
                x => month(x.fechaPlanilla)
            ),

            'Todos'

        );


        // FILTRO DE DÍAS

        days();


        // FILTRO DE RESPONSABLE

        options(

            'filtroResponsable',

            unique(
                data,
                x => x.responsable
            ),

            'Todos'

        );

    }


    // =====================================================
    // 10. AGRUPAR INFORMACIÓN PARA LOS GRÁFICOS
    // =====================================================

    function group(rows, key, average = false) {

        const map = new Map();


        rows.forEach(x => {

            const k = key(x) || 'SIN FECHA';


            if (!map.has(k)) {

                map.set(k, []);

            }


            map.get(k).push(x);

        });


        return [...map]

            .map(([k, a]) => [

                k,

                average
                    ? avg(a)
                    : a.length

            ])

            .filter(x => x[1] !== null);

    }


    // =====================================================
    // 11. GENERAR GRÁFICOS
    // =====================================================

    function chart(
        id,
        pairs,
        type,
        horizontal = false
    ) {

        // ELIMINAR GRÁFICO ANTERIOR

        if (charts[id]) {

            charts[id].destroy();

        }


        // VALIDAR LIBRERÍA CHART.JS

        if (typeof Chart === 'undefined') {

            return;

        }


        const donut = type === 'doughnut';


        // CREAR NUEVO GRÁFICO

        charts[id] = new Chart($(id), {

            type,


            data: {

                labels: pairs.map(x => x[0]),

                datasets: [

                    {

                        label: 'Valor',

                        data: pairs.map(x => x[1]),

                        backgroundColor: pairs.map(
                            x => colors[x[0]] || '#1683d8'
                        ),

                        borderWidth: 0

                    }

                ]

            },


            options: {

                responsive: true,

                maintainAspectRatio: false,

                animation: false,

                indexAxis: horizontal ? 'y' : 'x',


                plugins: {

                    legend: {

                        display: donut,

                        position: 'right'

                    }

                },


                ...(donut

                    ? {

                        cutout: '65%'

                    }

                    : {

                        scales: {

                            [horizontal ? 'x' : 'y']: {

                                beginAtZero: true

                            }

                        }

                    }

                )

            }

        });

    }


    // =====================================================
    // 12. FILTRAR Y ACTUALIZAR EL DASHBOARD
    // =====================================================

    function render() {

        // TEXTO DEL BUSCADOR

        const q = $('buscar')
            .value
            .trim()
            .toLowerCase();


        // -------------------------------------------------
        // APLICAR FILTROS
        // -------------------------------------------------

        filtered = data.filter(x =>

            (
                !$('filtroMes').value ||

                month(x.fechaPlanilla) ===
                $('filtroMes').value
            )

            &&

            (
                !$('filtroDia').value ||

                x.fechaPlanilla ===
                $('filtroDia').value
            )

            &&

            (
                !$('filtroEstado').value ||

                x.estadoOrden ===
                $('filtroEstado').value
            )

            &&

            (
                !$('filtroTiempo').value ||

                x.estadoTiempo ===
                $('filtroTiempo').value
            )

            &&

            (
                !$('filtroResponsable').value ||

                x.responsable ===
                $('filtroResponsable').value
            )

            &&

            (
                !q ||

                [

                    x.orden,

                    x.equipo,

                    x.descripcionEquipo,

                    x.descripcion,

                    x.responsable

                ].some(v =>

                    String(v || '')
                        .toLowerCase()
                        .includes(q)

                )

            )

        );


        // -------------------------------------------------
        // CALCULAR INDICADORES
        // -------------------------------------------------

        const total = filtered.length;


        const closed = filtered.filter(

            x => x.estadoOrden === 'ORDEN CERRADA'

        ).length;


        const open = filtered.filter(

            x => x.estadoOrden === 'ORDEN ABIERTA'

        ).length;


        // ÓRDENES TOTALES

        $('kpiTotal').textContent =
            nf.format(total);


        // ÓRDENES CERRADAS

        $('kpiCerradas').textContent =
            nf.format(closed);


        // ÓRDENES ABIERTAS

        $('kpiAbiertas').textContent =
            nf.format(open);


        // PORCENTAJE DE CIERRE

        $('kpiCierre').textContent = total

            ? (closed / total * 100).toFixed(1) + '%'

            : '—';


        // PROMEDIO DE DÍAS DE NOTIFICACIÓN

        $('kpiPromedio').textContent =
            avg(filtered)?.toFixed(2) ?? '—';


        // -------------------------------------------------
        // GRÁFICO ESTADO DE ORDEN
        // -------------------------------------------------

        chart(

            'chartEstadoOrden',

            group(
                filtered,
                x => x.estadoOrden
            ),

            'doughnut'

        );


        // -------------------------------------------------
        // GRÁFICO ESTADO DE TIEMPO
        // -------------------------------------------------

        chart(

            'chartEstadoTiempo',

            group(
                filtered,
                x => x.estadoTiempo
            ),

            'doughnut'

        );


        // -------------------------------------------------
        // GRÁFICOS POR RESPONSABLE
        // -------------------------------------------------

        for (const [id, average] of [

            ['chartResponsable', false],

            ['chartPromedioResponsable', true]

        ]) {

            const pairs = group(

                filtered,

                x => x.responsable,

                average

            ).sort(

                (a, b) => b[1] - a[1]

            );


            // AJUSTAR ALTURA DEL CONTENEDOR

            $(

                id === 'chartResponsable'

                    ? 'innerChartResponsable'

                    : 'innerChartPromedioResponsable'

            ).style.height =

                Math.max(240, pairs.length * 28) + 'px';


            // CREAR GRÁFICO

            chart(

                id,

                pairs,

                'bar',

                true

            );

        }


        // -------------------------------------------------
        // GRÁFICO ÓRDENES POR MES
        // -------------------------------------------------

        chart(

            'chartOrdenesMes',

            group(

                filtered,

                x => month(x.fechaPlanilla)

            ).sort(),

            'bar'

        );


        // -------------------------------------------------
        // GRÁFICO PROMEDIO DE DÍAS POR MES
        // -------------------------------------------------

        chart(

            'chartPromedioMes',

            group(

                filtered,

                x => month(x.fechaPlanilla),

                true

            ).sort(),

            'bar'

        );


        // ACTUALIZAR TABLA

        table();

    }


    // =====================================================
    // 13. CAMPOS DE LA TABLA DE DETALLE
    // =====================================================

    function cells(x) {

        return [

            date(x.fechaPlanilla),

            x.estadoOrden,

            x.estadoTiempo,

            x.orden,

            x.statusSAP,

            fmt(x.costoPlan),

            fmt(x.costoReal),

            date(x.fechaContab),

            x.textoNotificacion,

            x.dias ?? '—'

        ];

    }


    // POSICIÓN DEL NÚMERO DE ORDEN EN cells()

    const COLUMNA_ORDEN = 3;


    // =====================================================
    // 13.1 ACTIVIDADES DE UNA ORDEN (IW49N)
    // =====================================================

    const horas = v => nf.format(v) + ' h';


    // ORDEN QUE SE MUESTRA: DESCARTA RESPUESTAS ATRASADAS

    let ordenAbierta = null;


    async function verActividades(x) {

        ordenAbierta = x.orden;

        $('tituloActividades').textContent =
            `Orden ${x.orden} · ${x.descripcion}`;

        $('mensajeActividades').textContent = 'Consultando actividades…';

        $('cuerpoActividades').hidden = true;

        $('dialogoActividades').showModal();


        let mensaje = '';


        try {

            const res = await fetch(
                `${API_ACTIVIDADES}?orden=${encodeURIComponent(x.orden)}`,
                { cache: 'no-store' }
            );

            const json = await res.json();

            if (!res.ok || !json.ok) {

                throw Error(json.error || 'Respuesta inválida');

            }

            if (ordenAbierta !== x.orden) {

                return;

            }


            $('tablaActividades').replaceChildren(

                ...json.data.map(a => {

                    const tr = document.createElement('tr');

                    [

                        a.operacion || '—',

                        a.descripcion || '—',

                        a.puesto || '—',

                        a.horas == null
                            ? `${nf.format(a.duracion)} ${a.unidad || '(sin unidad)'}`
                            : horas(a.horas)

                    ].forEach(v => {

                        tr.insertCell().textContent = v;

                    });

                    tr.lastChild.className = 'num';

                    return tr;

                })

            );

            $('totalActividades').textContent = horas(json.resumen.horas);

            $('cuerpoActividades').hidden = !json.data.length;


            if (!json.data.length) {

                mensaje = 'Esta orden no tiene actividades cargadas de IW49N.';

            } else if (json.resumen.sinConvertir) {

                mensaje = 'El total no incluye las actividades cuya unidad no se puede pasar a horas.';

            } else if (!json.resumen.horas) {

                mensaje = 'Las actividades de esta orden no tienen duración definida en SAP.';

            }

        } catch (e) {

            console.error(e);

            mensaje = 'No se pudieron consultar las actividades: ' + e.message;

        }


        if (ordenAbierta === x.orden) {

            $('mensajeActividades').textContent = mensaje;

        }

    }


    $('btnCerrarActividades').addEventListener(

        'click',

        () => $('dialogoActividades').close()

    );


    // =====================================================
    // 14. GENERAR TABLA Y PAGINACIÓN
    // =====================================================

    function table() {

        // CALCULAR TOTAL DE PÁGINAS

        const pages = Math.max(

            1,

            Math.ceil(filtered.length / size)

        );


        page = Math.min(page, pages);


        const frag = document.createDocumentFragment();


        // GENERAR FILAS DE LA PÁGINA ACTUAL

        filtered

            .slice(

                (page - 1) * size,

                page * size

            )

            .forEach(x => {

                const tr = document.createElement('tr');


                cells(x).forEach((v, i) => {

                    const td = document.createElement('td');


                    // EL NÚMERO DE ORDEN ABRE SUS ACTIVIDADES

                    if (i === COLUMNA_ORDEN) {

                        const boton = document.createElement('button');

                        boton.type = 'button';

                        boton.className = 'ver-actividades';

                        boton.title = 'Ver las actividades de la orden';

                        boton.textContent = v;

                        boton.addEventListener('click', () => verActividades(x));

                        td.append(boton);

                    } else {

                        td.textContent = v;

                    }


                    tr.append(td);

                });


                frag.append(tr);

            });


        // ACTUALIZAR CONTENIDO DE LA TABLA

        $('tablaDetalle').replaceChildren(frag);


        // CONTADOR DE REGISTROS

        $('contador').textContent =
            nf.format(filtered.length) + ' registros';


        // INFORMACIÓN DE PAGINACIÓN

        $('paginaDetalleInfo').textContent =
            `Página ${page} de ${pages}`;


        // BOTONES DE PAGINACIÓN

        $('btnAnteriorDetalle').disabled =
            page <= 1;


        $('btnSiguienteDetalle').disabled =
            page >= pages;

    }


    // =====================================================
    // 15. CONSULTAR INFORMACIÓN DESDE NEON
    // =====================================================

    async function load() {

        // EVITAR CONSULTAS SIMULTÁNEAS

        if (busy) {

            return;

        }


        busy = true;


        $('btnActualizar').disabled = true;


        try {

            // CONSULTAR API

            const res = await fetch(API, {

                cache: 'no-store'

            });


            // CONVERTIR RESPUESTA A JSON

            const json = await res.json();


            // VALIDAR RESPUESTA

            if (

                !res.ok ||

                !json.ok ||

                !Array.isArray(json.data)

            ) {

                throw Error(

                    json.error || 'Respuesta inválida'

                );

            }


            // GUARDAR INFORMACIÓN

            data = json.data;


            // CONFIGURAR FILTROS

            filters();


            // ACTUALIZAR DASHBOARD

            render();


            // ---------------------------------------------
            // ESTADO DE LAS FUENTES DE INFORMACIÓN
            // ---------------------------------------------

            $('statusIW39').textContent =

                `IW39: ${nf.format(data.length)} órdenes`;


            $('statusIW47').textContent =

                `IW47: ${nf.format(json.coincidenciasIW47)} coincidencias`;


            $('statusMapa').textContent =

                'Cruce: por orden';


            // ÚLTIMA ACTUALIZACIÓN

            $('ultimaActualizacion').textContent =

                new Date(json.lastUpdate)
                    .toLocaleString('es-EC');


        } catch (e) {

            // MOSTRAR ERROR EN CONSOLA

            console.error(e);


            // MOSTRAR ERROR DE LA API

            $('statusIW39').textContent =

                'Error API 5006: ' + e.message;


            $('statusIW47').textContent =

                'Sin actualización';


            $('statusMapa').textContent =

                'Datos anteriores, si existen';


        } finally {

            busy = false;


            $('btnActualizar').disabled = false;

        }

    }


    // =====================================================
    // 16. EVENTO BOTÓN ACTUALIZAR
    // =====================================================

    $('btnActualizar').addEventListener(

        'click',

        load

    );


    // =====================================================
    // 17. EVENTO FILTRO DE MES
    // =====================================================

    $('filtroMes').addEventListener(

        'change',

        () => {

            days();

            page = 1;

            render();

        }

    );


    // =====================================================
    // 18. EVENTOS DE FILTROS GENERALES
    // =====================================================

    [

        'filtroDia',

        'filtroEstado',

        'filtroTiempo',

        'filtroResponsable'

    ].forEach(id => {

        $(id).addEventListener(

            'change',

            () => {

                page = 1;

                render();

            }

        );

    });


    // =====================================================
    // 19. EVENTO DEL BUSCADOR
    // =====================================================

    $('buscar').addEventListener(

        'input',

        () => {

            page = 1;

            render();

        }

    );


    // =====================================================
    // 20. LIMPIAR FILTROS
    // =====================================================

    $('btnLimpiar').addEventListener(

        'click',

        () => {

            [

                'filtroMes',

                'filtroDia',

                'filtroEstado',

                'filtroTiempo',

                'filtroResponsable',

                'buscar'

            ].forEach(id => {

                $(id).value = '';

            });


            days();

            page = 1;

            render();

        }

    );


    // =====================================================
    // 21. BOTÓN PÁGINA ANTERIOR
    // =====================================================

    $('btnAnteriorDetalle').addEventListener(

        'click',

        () => {

            page--;

            table();

        }

    );


    // =====================================================
    // 22. BOTÓN PÁGINA SIGUIENTE
    // =====================================================

    $('btnSiguienteDetalle').addEventListener(

        'click',

        () => {

            page++;

            table();

        }

    );


    // =====================================================
    // 23. DESCARGAR INFORMACIÓN EN EXCEL
    // =====================================================

    $('btnDescargarDetalle').addEventListener(

        'click',

        () => {

            // VALIDAR LIBRERÍA EXCEL

            if (typeof XLSX === 'undefined') {

                alert(
                    'No se cargó la biblioteca Excel'
                );

                return;

            }


            // CREAR LIBRO DE EXCEL

            const wb = XLSX.utils.book_new();


            // ---------------------------------------------
            // ENCABEZADOS Y REGISTROS
            // ---------------------------------------------

            const rows = [

                [

                    'Fecha planificada SAP',

                    'Estado orden',

                    'Estado tiempo',

                    'Orden',

                    'Status SAP',

                    'Costo plan',

                    'Costo real',

                    'Fecha contab.',

                    'Texto notificación',

                    'Días',

                    'Responsable',

                    'Equipo'

                ],


                ...filtered.map(x => [

                    x.fechaPlanilla,

                    x.estadoOrden,

                    x.estadoTiempo,

                    x.orden,

                    x.statusSAP,

                    x.costoPlan,

                    x.costoReal,

                    x.fechaContab,

                    x.textoNotificacion,

                    x.dias,

                    x.responsable,

                    x.equipo

                ])

            ];


            // AGREGAR HOJA AL LIBRO

            XLSX.utils.book_append_sheet(

                wb,

                XLSX.utils.aoa_to_sheet(rows),

                'Ordenes'

            );


            // DESCARGAR ARCHIVO

            XLSX.writeFile(

                wb,

                'Ordenes_SAP.xlsx'

            );

        }

    );


    // =====================================================
    // 24. CARGA INICIAL DE INFORMACIÓN
    // =====================================================

    load();


    // =====================================================
    // 25. ACTUALIZACIÓN AUTOMÁTICA
    // =====================================================

    // CONSULTAR API CADA 60 SEGUNDOS

    setInterval(

        load,

        60000

    );

})();