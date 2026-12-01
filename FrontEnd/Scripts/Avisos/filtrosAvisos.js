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
    monthFilter.value = "Todas";
    configureDays();
    dayFilter.value = "Todas";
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
// MESES
// =========================================================

function configureMonths() {

    const currentValue =
        monthFilter.value;

    const ordenMeses = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
    const months = uniqueValues(DATA, "mes").sort((a,b) => ordenMeses.indexOf(a.toLowerCase()) - ordenMeses.indexOf(b.toLowerCase()));


    monthFilter.innerHTML = `
        <option value="Todas">
            Todas
        </option>
    `;


    months.forEach(
        value => {

            const option =
                document.createElement(
                    "option"
                );

            option.value =
                value;

            option.textContent =
                value;

            monthFilter.appendChild(
                option
            );

        }
    );


    if (
        months.includes(
            currentValue
        )
    ) {

        monthFilter.value =
            currentValue;

    } else {

        monthFilter.value =
            "Todas";

    }

}


// =========================================================
// DÍAS / FECHA DE AVISO
// =========================================================

function configureDays() {

    const currentValue = dayFilter.value;
    const selectedMonth = monthFilter.value;

    const dates = [...new Set(
        DATA
            .filter(item =>
                selectedMonth === "Todas" ||
                safeText(item.mes) === selectedMonth
            )
            .map(item => safeText(item.fechaAviso).trim())
            .filter(Boolean)
    )].sort((a, b) => {
        const parse = value => {
            const m = value.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/);
            return m ? new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])).getTime() : 0;
        };
        return parse(a) - parse(b);
    });

    dayFilter.innerHTML = '<option value="Todas">Todos los días</option>';

    dates.forEach(value => {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = value;
        dayFilter.appendChild(option);
    });

    dayFilter.value = dates.includes(currentValue) ? currentValue : "Todas";
}


// =========================================================
// CONFIGURAR FILTROS
// =========================================================

function configureFilters() {

    configureMonths();
    configureDays();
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

    const mes =
        monthFilter.value;

    const dia =
        dayFilter.value;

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

            const cumpleMes =
                mes === "Todas" ||
                safeText(
                    item.mes
                ) === mes;


            const cumpleDia =
                dia === "Todas" ||
                safeText(item.fechaAviso).trim() === dia;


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
                cumpleMes &&
                cumpleDia &&
                cumpleClasificacion &&
                cumpleEstado &&
                cumpleTiempo &&
                cumpleResponsable
            );

        }
    );

}
