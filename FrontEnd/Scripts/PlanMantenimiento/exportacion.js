/* ======================================================
   EXPORTAR
   ====================================================== */

function exportCsv(){

  const filtered =
    filteredRows();


  const lines = [[

    "CODIGO_SAP",

    "DENOMINACION",

    "CANTIDAD_DEMANDA",

    "VALOR_UNITARIO",

    "VALOR_DEMANDA",

    "LINEA",

    "EQUIPO",

    "SISTEMA",

    "FRECUENCIA",

    "MESES_PROGRAMADOS",

    "CRITICIDAD",

    "JUSTIFICACION",

    "STOCK",

    "ESTADO", "PLAN_S4", "PLAN_SAP_VALIDADO", "VALIDACION_SAP", "EXISTE_EN_SAP", "PLAN_EN_EP00", "STATUS_PLAN_SAP", "APARECE_IP24", "COINCIDE_POSICION_TECNICA", "POSICION_COINCIDENTE_EN_IP24", "POSICIONES_SAP_COINCIDENTES", "CODIGO_EQUIPO", "UBICACION_TECNICA", "HOJA_DE_RUTA", "TIPO_HOJA_RUTA", "DATOS_POR_COMPLETAR", "ACCION_REQUERIDA"

  ]];


  filtered.forEach(
    ({r,occ}) => {
      const v=sapInfo(r);


      lines.push([

        codeOf(r),

        txt(
          field(
            r,
            "DENOMINACION"
          )
        ),

        qtyOf(r) * occ,

        unitOf(r),

        totalOf(r) * occ,

        lineOf(r),

        equipOf(r),

        systemOf(r),

        freqOf(r),

        getMonths(r)
          .join(" / "),

        critOf(r),

        justOf(r),

        stockOf(r),

        statusFor(
          r,
          occ
        ).label, r.PLAN_S4, r.PLAN_SAP_VALIDADO, v.state, boolLabel(v.exists), boolLabel(v.center), v.status, boolLabel(v.ip24), boolLabel(v.tech), boolLabel(v.position24), v.positions, r.CODIGO_EQUIPO, r.UBICACION_TECNICA, r.HOJA_DE_RUTA, r.TIPO_HOJA_RUTA, v.missing.join("; "), v.action.join("; ")

      ]);

    }
  );


  const quote =
    v =>
      `"${String(v ?? "").replaceAll('"','""')}"`;


  const csv =

    "\ufeff"

    +

    lines
      .map(
        row =>
          row
            .map(quote)
            .join(";")
      )
      .join("\n");


  const blob =
    new Blob(
      [csv],
      {
        type:
          "text/csv;charset=utf-8"
      }
    );


  const a =
    document.createElement(
      "a"
    );


  a.href =
    URL.createObjectURL(
      blob
    );


  a.download =
    "demanda_plan_mantenimiento.csv";


  a.click();


  URL.revokeObjectURL(
    a.href
  );

}


