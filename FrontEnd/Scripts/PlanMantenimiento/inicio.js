/* ======================================================
   INICIO
   ====================================================== */

async function init(){

  try{
    mountSapUi();

    const savedDataset =
      await loadLocalDataset()
        .catch(() => null);

    if(
      savedDataset &&
      Array.isArray(savedDataset.rows) &&
      savedDataset.rows.length
    ){

      rawData =
        validateDataset(savedDataset.rows);

      updateDataSourceStatus(
        savedDataset
      );

    }else{

      rawData = await fetchPortalDataset();

      updateDataSourceStatus(
        null
      );

    }


    initializeFilters();
    updateFilterSummaries();


    $("#btnUploadExcel")
      .addEventListener(
        "click",
        () => {
          $("#excelFile").click();
        }
      );


    $("#excelFile")
      .addEventListener(
        "change",
        event => {
          const file =
            event.target.files &&
            event.target.files[0];

          if(file){
            handleExcelUpload(file);
          }
        }
      );


    $("#searchLine")
      .addEventListener(
        "input",
        () =>
          filterVisible(
            "filterLine",
            "#searchLine"
          )
      );


    $("#searchEquipment")
      .addEventListener(
        "input",
        () =>
          filterVisible(
            "filterEquipment",
            "#searchEquipment"
          )
      );


    $("#searchSystem")
      .addEventListener(
        "input",
        () =>
          filterVisible(
            "filterSystem",
            "#searchSystem"
          )
      );


    $("#pageSize")
      .addEventListener(
        "change",
        () => {

          page = 1;

          renderDashboard();

        }
      );


    $("#prevPage")
      .addEventListener(
        "click",
        () => {

          if(
            page > 1
          ){

            page--;

            renderDashboard();

          }

        }
      );


    $("#nextPage")
      .addEventListener(
        "click",
        () => {

          page++;

          renderDashboard();

        }
      );


    $("#btnClearInline").addEventListener("click", () => $("#btnClear").click());

    $("#btnClear")
      .addEventListener(
        "click",
        clearFilters
      );


    $("#btnExport")
      .addEventListener(
        "click",
        exportCsv
      );


    $("#btnOnlyMissing")
      .addEventListener(
        "click",
        () => {

          onlyMissing =
            !onlyMissing;


          page = 1;


          $("#btnOnlyMissing")
            .textContent =

              onlyMissing

                ? "Ver todos"

                : "Ver faltantes";


          renderDashboard();

        }
      );


    renderDashboard();

  }catch(error){

    console.error(
      error
    );


    $("#resultSummary")
      .textContent =
        "No se pudo cargar la base del plan.";


    $("#demandTable tbody")
      .innerHTML = `

        <tr>

          <td
            colspan="20"
            class="empty">

            Error cargando
            data_plan_mantenimiento.json

          </td>

        </tr>

      `;

  }

}


