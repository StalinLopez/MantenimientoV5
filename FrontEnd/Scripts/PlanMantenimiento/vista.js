/* ======================================================
   FORMATOS
   ====================================================== */

function money(v){

  return new Intl.NumberFormat(
    "es-EC",
    {
      style:"currency",
      currency:"USD",
      minimumFractionDigits:0,
      maximumFractionDigits:2
    }
  ).format(
    num(v)
  );

}


function quantity(v){

  return new Intl.NumberFormat(
    "es-EC",
    {
      minimumFractionDigits:0,
      maximumFractionDigits:2
    }
  ).format(
    num(v)
  );

}


function escapeHtml(s){

  return String(
    s ?? ""
  ).replace(
    /[&<>"']/g,
    m => ({
      "&":"&amp;",
      "<":"&lt;",
      ">":"&gt;",
      "\"":"&quot;",
      "'":"&#039;"
    }[m])
  );

}


function critBadge(v){

  if(
    v === "ALTO"
  ){
    return "crit-high";
  }

  if(
    v === "MEDIO"
  ){
    return "crit-medium";
  }

  if(
    v === "BAJO"
  ){
    return "crit-low";
  }

  return "badge-gray";

}


function renderTable(
  filtered
){

  pageSize =
    Number(
      $("#pageSize").value
    );


  const totalPages =
    Math.max(
      1,
      Math.ceil(
        filtered.length
        /
        pageSize
      )
    );


  if(
    page > totalPages
  ){
    page =
      totalPages;
  }


  const start =
    (page - 1)
    *
    pageSize;


  const rows =
    filtered.slice(
      start,
      start + pageSize
    );


  const tbody =
    $("#demandTable tbody");


  if(
    !rows.length
  ){

    tbody.innerHTML = `

      <tr>

        <td
          colspan="20"
          class="empty">

          No existen registros para los filtros seleccionados.

        </td>

      </tr>

    `;

  }else{


    tbody.innerHTML =
      rows.map(
        ({r,occ}) => {


          const st =
            statusFor(
              r,
              occ
            );


          const months =
            getMonths(
              r
            )
            .map(
              m =>
                MONTH_LABEL[m]
            )
            .join(" · ");


          const sap = sapInfo(r);
          const crit =
            critOf(r);


          return `

            <tr>

              <td>
                ${escapeHtml(codeOf(r))}
              </td>

              <td
                title="${escapeHtml(txt(field(r,"DENOMINACION")))}">

                ${escapeHtml(txt(field(r,"DENOMINACION")))}

              </td>

              <td class="num">
                ${quantity(qtyOf(r)*occ)}
              </td>

              <td class="num">
                ${money(unitOf(r))}
              </td>

              <td class="num">
                <strong>
                  ${money(totalOf(r)*occ)}
                </strong>
              </td>

              <td>
                ${escapeHtml(lineOf(r))}
              </td>

              <td>
                ${escapeHtml(equipOf(r))}
              </td>

              <td>
                ${escapeHtml(systemOf(r))}
              </td>

              <td>
                ${escapeHtml(freqOf(r))}
              </td>

              <td>
                ${escapeHtml(months)}
              </td>

              <td>

                <span
                  class="badge ${critBadge(crit)}">

                  ${escapeHtml(crit || "N/A")}

                </span>

              </td>

              ${renderSapCells(r,sap)}
            </tr>

          `;

        }
      ).join("");

  }


  $("#resultSummary")
    .textContent =
      `Mostrando ${filtered.length.toLocaleString("es-EC")} registros filtrados`;


  $("#pageInfo")
    .textContent =
      `Página ${page} de ${totalPages}`;


  $("#prevPage")
    .disabled =
      page <= 1;


  $("#nextPage")
    .disabled =
      page >= totalPages;

}


// Etiquetas dibujadas sobre las barras y total en el centro de la dona.
// No requiere librerías adicionales y responde a los filtros existentes.
const demandValueLabels = {
  id: "demandValueLabels",
  afterDatasetsDraw(chart) {
    if (chart.canvas.id !== "monthlyChart") return;
    const {ctx, chartArea} = chart;
    const dataset = chart.data.datasets[0];
    const meta = chart.getDatasetMeta(0);
    ctx.save();
    ctx.fillStyle = "#0756a5";
    ctx.font = "bold 11px Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    meta.data.forEach((bar, i) => {
      const value = Number(dataset.data[i]) || 0;
      if (value <= 0) return;
      const label = "$" + Math.round(value).toLocaleString("es-EC");
      const maxWidth = Math.max(36, bar.width + 26);
      ctx.fillText(label, bar.x, Math.max(chartArea.top + 13, bar.y - 5), maxWidth);
    });
    ctx.restore();
  }
};

const criticidadCenterValue = {
  id: "criticidadCenterValue",
  afterDatasetsDraw(chart) {
    if (chart.canvas.id !== "justificationChart") return;
    const arc = chart.getDatasetMeta(0).data[0];
    if (!arc) return;
    const total = chart.data.datasets[0].data.reduce((a,b) => a + (Number(b)||0), 0);
    const {ctx} = chart;
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#102d55";
    ctx.font = "bold 13px Arial, sans-serif";
    ctx.fillText(money(total), arc.x, arc.y - 7, arc.innerRadius * 1.85);
    ctx.fillStyle = "#6b829d";
    ctx.font = "11px Arial, sans-serif";
    ctx.fillText("Total", arc.x, arc.y + 13);
    ctx.restore();
  }
};

function renderCharts(
  filtered
){

  if(
    typeof Chart === "undefined"
  ){
    return;
  }


  if(
    monthlyChart
  ){
    monthlyChart.destroy();
  }


  monthlyChart =
    new Chart(

      $("#monthlyChart"),

      {

        type:"bar",

        data:{

          labels:
            MONTHS.map(
              m =>
                MONTH_LABEL[m]
            ),

          datasets:[{

            label:"Demanda",

            data:
              monthlyData(),

            backgroundColor:
              "#2696e5",

            borderRadius:
              5

          }]

        },

        options:{

          responsive:true,

          maintainAspectRatio:false,

          plugins:{
            demandValueLabels: {},
            legend:{
              display:false
            },

            tooltip:{

              callbacks:{

                label:
                  c =>
                    money(
                      c.raw
                    )

              }

            }

          },

          scales:{

            x:{
              grid:{
                display:false
              }
            },

            y:{
              beginAtZero:true,
              grace:"18%"
            }

          }

        },
        plugins:[demandValueLabels]

      }

    );


  const justification = calculateCriticality(filtered);


  if(
    justificationChart
  ){
    justificationChart.destroy();
  }


  const criticidadLegend = $("#criticidadLegend");
  if (criticidadLegend) {
    const order = ["ALTO", "MEDIO", "BAJO", "SIN ASIGNAR"];
    const sum = Object.values(justification).reduce((a,b)=>a+b,0);
    const color = {"ALTO":"#ef4444","MEDIO":"#f59e0b","BAJO":"#10b981","SIN ASIGNAR":"#94a3b8"};
    criticidadLegend.replaceChildren();
    order.forEach(key => {
      const amount = Object.entries(justification).reduce((acc,[name,val]) =>
        acc + (String(name).toUpperCase().includes(key === "ALTO" ? "ALT" : key === "MEDIO" ? "MED" : key === "BAJO" ? "BAJ" : "SIN ASIGNAR") ? val : 0), 0);
      const item = document.createElement("div");
      item.className = "crit-legend-item";
      const dot = document.createElement("span"); dot.className = "crit-dot"; dot.style.background = color[key];
      const detail = document.createElement("div");
      const label = document.createElement("strong"); label.textContent = key;
      const value = document.createElement("b"); value.textContent = money(amount);
      const pct = document.createElement("small"); pct.textContent = (sum ? amount / sum * 100 : 0).toLocaleString("es-EC", {maximumFractionDigits:1}) + "%";
      detail.append(label,value,pct); item.append(dot,detail); criticidadLegend.append(item);
    });
  }

  justificationChart =
    new Chart(

      $("#justificationChart"),

      {

        type:"doughnut",

        data:{

          labels:
            Object.keys(
              justification
            ),

          datasets:[{

            data:
              Object.values(
                justification
              ),

            backgroundColor:Object.keys(justification).map(k => {
              const v = String(k).toUpperCase();
              return v.includes("ALT") ? "#ef4444" : v.includes("MED") ? "#f59e0b" : v.includes("BAJ") ? "#10b981" : "#94a3b8";
            }),

            borderWidth:2,

            borderColor:"#fff"

          }]

        },

        options:{

          responsive:true,

          maintainAspectRatio:false,

          cutout:"62%",

          plugins:{

            legend:{ display:false },

            tooltip:{

              callbacks:{

                label:
                  c =>
                    `${c.label}: ${money(c.raw)}`

              }

            }

          }

        },
        plugins:[criticidadCenterValue]

      }

    );

}


/* ======================================================
   RENDER GENERAL
   ====================================================== */

function renderDashboard(){

  const filtered =
    filteredRows();


  updateKpis(filtered);
  renderSapSummary(filtered);


  renderTable(
    filtered
  );


  renderCharts(
    filtered
  );

}



function updateKpis(filtered){
  const selections=allSelections(), k=calculateKpis(filtered,selections);
  const set=(id,value)=>{const el=$("#"+id);if(el)el.textContent=value;};
  set("kpiFilteredValue",money(k.filteredValue));set("kpiSelectedMonths",selections.month.length?selections.month.map(m=>MONTH_LABEL[m]).join(" · "):"Todos los meses");set("kpiAnnualValue",money(k.annualValue));set("kpiRecords",`${filtered.length.toLocaleString("es-EC")} registros filtrados`);set("kpiFilteredRecords",filtered.length.toLocaleString("es-EC"));set("kpiProgrammedMonths",k.monthsWithDemand.toLocaleString("es-EC"));
}
const SAP_HEADERS=["Plan S/4","Registro SAP","Centro EP00","Estado SAP","Programación IP24","Posición técnica","Equipo / ubicación / HR","Datos por completar","Acción requerida"];
function boolLabel(v){return v===true?"Sí":v===false?"No":"Sin validar";}
function renderSapCells(r,v){
  const esc=escapeHtml, cell=t=>`<td>${esc(t||"—")}</td>`;
  const technical=[`Equipo: ${txt(r.CODIGO_EQUIPO)||"—"}`,`UT: ${txt(r.UBICACION_TECNICA)||"—"}`,`HR: ${txt(r.HOJA_DE_RUTA)||"—"} (${txt(r.TIPO_HOJA_RUTA)||"—"})`].join(" · ");
  const cl=v.state==="EN SAP - EN IP24"&&v.tech===true&&v.center===true?"badge-green":v.exists===false||v.state==="SIN REFERENCIA S4"?"badge-red":"badge-amber";
  return cell(v.plan)+`<td><span class="badge ${cl}">${esc(v.state)}</span><small style="display:block">Existe: ${esc(boolLabel(v.exists))}</small></td>`+cell(boolLabel(v.center))+cell(v.status)+cell(boolLabel(v.ip24)+" · Posición: "+boolLabel(v.position24))+cell(boolLabel(v.tech)+(v.positions?" · "+v.positions:""))+cell(technical)+cell(v.missing.join("; ")||"Sin faltantes identificados")+cell(v.action.join("; ")||"Revisar vigencia según procedimiento");
}
function mountSapUi(){
  if($("#sapPanel"))return;
  const table=$("#demandTable"), head=table?.tHead?.rows?.[0];
  if(head) for(const name of SAP_HEADERS){const th=document.createElement("th");th.textContent=name;th.dataset.sapColumn="1";head.append(th);}
  const panel=document.createElement("section");panel.id="sapPanel";panel.style.cssText="border:1px solid #cbd5e1;border-radius:8px;padding:12px;margin:12px 0;background:#fff;color:#17324d";
  panel.innerHTML=`<strong>Validación de planes de mantenimiento SAP</strong><div id="sapSummary" style="margin:8px 0" aria-live="polite"></div><details><summary>Filtrar estado SAP</summary><div id="filterSap" style="display:flex;flex-wrap:wrap;gap:8px;margin:8px 0"></div></details><label style="display:block;margin:8px 0"><input type="checkbox" id="includeWithoutMonth"> Incluir registros sin mes (sin demanda calculada)</label><button type="button" id="restorePortalData">Usar base JSON del portal</button><small style="display:block;margin-top:8px">Validación según la descarga SAP incorporada al JSON; no es una consulta en vivo. Los datos faltantes son una guía, no requisitos universales. IP24 no confirma ejecución.</small>`;
  const anchor=table?.closest(".table-card")||table?.parentElement; if(anchor) anchor.before(panel);else document.body.append(panel);
  $("#includeWithoutMonth").addEventListener("change",e=>{includeWithoutMonth=e.target.checked;page=1;renderDashboard();});
  $("#restorePortalData").addEventListener("click",restorePortalDataset);
  const input=$("#excelFile");if(input)input.accept=".xlsx,.xls,.xlsm,.json";
  const upload=$("#btnUploadExcel");if(upload)upload.textContent="Cargar Excel / JSON";
}
function renderSapSummary(filtered){
  const node=$("#sapSummary");if(!node)return;
  const selected=allSelections(); const all=rawData.filter(r=>matchesAll(r,selected)); const v=sapSummary(all);
  node.textContent=`Registros en alcance: ${quantity(v.total)} · Existencia confirmada: ${quantity(v.exists)} (${v.total?(100*v.exists/v.total).toFixed(1):"0"} %) · En IP24: ${quantity(v.ip24)} · Por revisar: ${quantity(v.review)} · Filas visibles: ${quantity(filtered.length)}`;
}
