// =========================================================
// TABLA
// =========================================================

function renderTable(
    data
) {

    tbody.innerHTML = "";


    const fragment =
        document.createDocumentFragment();


    data.forEach(
        item => {

            const tr =
                document.createElement(
                    "tr"
                );


            const columns = [

                item.responsable,

                item.notificacion,

                item.orden,

                item.estadoSAPOrden,

                item.descripcion,

                item.descripcion1,

                item.descripcion2,

                item.fechaAviso,

                item.fechaContab,

                // CORREGIDO
                item.dias,

                item.estadoTiempo,

                item.textoNotificacion,

                item.costoReal

            ];


            columns.forEach(
                value => {

                    const td =
                        document.createElement(
                            "td"
                        );


                    td.textContent =
                        safeText(
                            value
                        );


                    tr.appendChild(
                        td
                    );

                }
            );

            // Acción OT: solo permite crear cuando el aviso no tiene orden.
            const actionTd = document.createElement("td");
            const ordenActual = String(item.orden ?? "").trim();

            if (tieneOrden(ordenActual)) {
                const existing = document.createElement("span");
                existing.className = "ot-existing";
                existing.textContent = "✓ OT " + ordenActual;
                actionTd.appendChild(existing);
            } else {
                const btn = document.createElement("button");
                btn.type = "button";
                btn.className = "btn-create-ot";
                btn.textContent = "+ Crear OT";
                btn.disabled = true;
                btn.title = "Pendiente conectar el backend seguro de creación de OT";
                actionTd.appendChild(btn);
            }

            tr.appendChild(actionTd);

            fragment.appendChild(
                tr
            );

        }
    );


    tbody.appendChild(
        fragment
    );

}

// =========================================================
// DESCARGAR CSV
// =========================================================

function downloadCSV() {

    const data =
        getFilteredData();


    const headers = [

        "Responsable",

        "Notificación",

        "Orden",

        "Status sistema",

        "Descripción",

        "Descripción_1",

        "Descripción_2",

        "Fecha de aviso",

        "Fecha contab.",

        "Días Notificación",

        "Estado Tiempo",

        "Texto de notificación",

        "Costo real",

        "Acción OT"

    ];


    const rows =
        data.map(
            item => [

                item.responsable,

                item.notificacion,

                item.orden,

                item.estadoSAPOrden,

                item.descripcion,

                item.descripcion1,

                item.descripcion2,

                item.fechaAviso,

                item.fechaContab,

                // CORREGIDO
                item.dias,

                item.estadoTiempo,

                item.textoNotificacion,

                item.costoReal,
                tieneOrden(item.orden) ? "OT existente" : "Sin OT"

            ]
        );


    const escapeCSV =
        value => {

            const text =
                safeText(
                    value
                )
                .replace(
                    /"/g,
                    '""'
                );


            return `"${text}"`;

        };


    const csv = [

        headers
            .map(
                escapeCSV
            )
            .join(
                ";"
            ),

        ...rows.map(
            row =>
                row
                    .map(
                        escapeCSV
                    )
                    .join(
                        ";"
                    )
        )

    ].join(
        "\n"
    );


    const blob =
        new Blob(
            [
                "\uFEFF" +
                csv
            ],
            {
                type:
                    "text/csv;charset=utf-8;"
            }
        );


    const url =
        URL.createObjectURL(
            blob
        );


    const link =
        document.createElement(
            "a"
        );


    link.href =
        url;


    link.download =
        "detalle_avisos_sap.csv";


    document.body.appendChild(
        link
    );


    link.click();


    document.body.removeChild(
        link
    );


    URL.revokeObjectURL(
        url
    );

}
