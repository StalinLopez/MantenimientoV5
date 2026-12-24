// =========================================================
// CHECKBOXES
// =========================================================

function createCheckboxes(
    container,
    values,
    prefix
) {

    const previous = Array.from(container.querySelectorAll('input[type="checkbox"]')).map(input => ({ value: input.value, checked: input.checked }));
    const previousMap = new Map(previous.map(item => [item.value, item.checked]));
    container.innerHTML = "";

    values.forEach(
        (value, index) => {

            const label =
                document.createElement(
                    "label"
                );

            const input =
                document.createElement(
                    "input"
                );

            input.type =
                "checkbox";

            input.checked = previousMap.has(value) ? previousMap.get(value) : true;

            input.value =
                value;

            input.id =
                `${prefix}_${index}`;

            input.addEventListener(
                "change",
                () => { updateFilterCounts(); renderDashboard(); }
            );


            const span =
                document.createElement(
                    "span"
                );

            span.textContent =
                value;


            label.appendChild(
                input
            );

            label.appendChild(
                span
            );

            container.appendChild(
                label
            );

        }
    );
}


function updateFilterCounts() {
    [[statusChecks, "statusCount"], [timeChecks, "timeCount"], [responsibleChecks, "responsibleCount"]].forEach(([container, id]) => {
        const count = container.querySelectorAll('input[type="checkbox"]:checked').length;
        const element = document.getElementById(id);
        if (element) element.textContent = `${count} seleccionado${count === 1 ? "" : "s"}`;
    });
}

function resetFilters() {
    filtroFecha.limpiar();
    classFilter.value = "Todas";
    [statusChecks, timeChecks, responsibleChecks].forEach(container => {
        container.querySelectorAll('input[type="checkbox"]').forEach(input => { input.checked = true; });
    });
    updateFilterCounts();
    renderDashboard();
}

function selectedValues(
    container
) {

    return Array.from(
        container.querySelectorAll(
            'input[type="checkbox"]:checked'
        )
    ).map(
        input =>
            input.value
    );
}


// =========================================================
// MES Y DÍA (FECHA DE AVISO)
// =========================================================

const filtroFecha = crearFiltroFecha({
    mes: monthFilter,
    dia: dayFilter,
    alCambiar: () => renderDashboard()
});


// =========================================================
// CONFIGURAR FILTROS
// =========================================================

function configureFilters() {

    filtroFecha.actualizar(DATA.map(item => item.fechaISO));
    const anterior = classFilter.value;
    const clases = uniqueValues(DATA, "clasificacion");
    classFilter.replaceChildren(new Option("Todas las clasificaciones", "Todas"), ...clases.map(v => new Option(v, v)));
    classFilter.value = clases.includes(anterior) ? anterior : "Todas";

    const estados =
        uniqueValues(
            DATA,
            "estadoFinal"
        );


    const tiempos =
        uniqueValues(
            DATA,
            "estadoTiempo"
        );


    const responsables =
        uniqueValues(
            DATA,
            "responsable"
        );


    createCheckboxes(
        statusChecks,
        estados,
        "estado"
    );


    createCheckboxes(
        timeChecks,
        tiempos,
        "tiempo"
    );


    createCheckboxes(
        responsibleChecks,
        responsables,
        "responsable"
    );
    updateFilterCounts();

}


// =========================================================
// FILTRAR DATOS
// =========================================================

function getFilteredData() {

    const clasificacion =
        classFilter.value;


    const estados =
        selectedValues(
            statusChecks
        );


    const tiempos =
        selectedValues(
            timeChecks
        );


    const responsables =
        selectedValues(
            responsibleChecks
        );


    return DATA.filter(
        item => {

            const cumpleFecha =
                filtroFecha.acepta(item.fechaISO);


            const cumpleClasificacion =
                clasificacion === "Todas" ||
                safeText(
                    item.clasificacion
                ) === clasificacion;


            const cumpleEstado =
                estados.includes(
                    safeText(
                        item.estadoFinal
                    )
                );


            const cumpleTiempo =
                tiempos.includes(
                    safeText(
                        item.estadoTiempo
                    )
                );


            const cumpleResponsable =
                responsables.includes(
                    safeText(
                        item.responsable
                    )
                );


            return (
                cumpleFecha &&
                cumpleClasificacion &&
                cumpleEstado &&
                cumpleTiempo &&
                cumpleResponsable
            );

        }
    );

}
