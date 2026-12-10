function clearFilterContainers(){
  [
    "filterMonth",
    "filterLine",
    "filterEquipment",
    "filterSystem",
    "filterJustification",
    "filterCriticality",
    "filterFrequency", "filterSap"
  ].forEach(id=>{
    const el = document.getElementById(id);
    if(el) el.innerHTML = "";
  });

  if($("#searchLine")) $("#searchLine").value = "";
  if($("#searchEquipment")) $("#searchEquipment").value = "";
  if($("#searchSystem")) $("#searchSystem").value = "";
}

/* ======================================================
   FILTROS POWER BI
   ====================================================== */

const FILTERS = {

  month:{
    container:"filterMonth",
    get:r => getMonths(r)
  },

  line:{
    container:"filterLine",
    get:r => lineOf(r)
  },

  equipment:{
    container:"filterEquipment",
    get:r => equipOf(r)
  },

  system:{
    container:"filterSystem",
    get:r => systemOf(r)
  },

  justification:{
    container:"filterJustification",
    get:r => justOf(r)
  },

  criticality:{
    container:"filterCriticality",
    get:r => critOf(r)
  },

  sap:{container:"filterSap",get:r=>sapState(r)},
  frequency:{
    container:"filterFrequency",
    get:r => freqOf(r)
  }

};


function selectedValues(
  filterName
){

  const id =
    FILTERS[
      filterName
    ].container;

  return [
    ...document.querySelectorAll(
      `#${id} input:checked`
    )
  ].map(
    x => x.value
  );

}


function allSelections(){

  const result = {};

  Object.keys(
    FILTERS
  ).forEach(
    name => {

      result[name] =
        selectedValues(
          name
        );

    }
  );

  return result;

}


function matchesFilter(
  row,
  filterName,
  selected
){

  if(
    !selected.length
  ){
    return true;
  }

  const value =
    FILTERS[
      filterName
    ].get(
      row
    );

  if(
    filterName === "month"
  ){

    return selected.some(
      x =>
        value.includes(x)
    );

  }

  return selected.includes(
    value
  );

}


function matchesAll(
  row,
  selections,
  ignore = null
){

  for(
    const name
    of Object.keys(
      FILTERS
    )
  ){

    if(
      name === ignore
    ){
      continue;
    }

    if(
      !matchesFilter(
        row,
        name,
        selections[name]
      )
    ){
      return false;
    }

  }

  return true;

}


/*
  Segmentadores encadenados:
  cada filtro se recalcula según
  todos los otros filtros.
*/
function availableValues(
  filterName,
  selections
){

  const validRows =
    rawData.filter(
      row =>
        matchesAll(
          row,
          selections,
          filterName
        )
    );


  if(
    filterName === "month"
  ){

    const set =
      new Set();

    validRows.forEach(
      row => {

        getMonths(
          row
        ).forEach(
          m =>
            set.add(m)
        );

      }
    );

    return MONTHS.filter(
      m =>
        set.has(m)
    );

  }


  const set =
    new Set();


  validRows.forEach(
    row => {

      const value =
        FILTERS[
          filterName
        ].get(
          row
        );

      if(value){
        set.add(value);
      }

    }
  );


  return [
    ...set
  ].sort(
    (a,b) =>
      a.localeCompare(
        b,
        "es"
      )
  );

}


/* ======================================================
   CREAR SEGMENTADORES
   ====================================================== */

function renderFilter(
  filterName,
  values,
  selected = []
){

  const container =
    document.getElementById(
      FILTERS[
        filterName
      ].container
    );

  const selectedSet =
    new Set(
      selected
    );


  if(!container) return;
  container.innerHTML =
    values.map(
      v => `

      <label class="check-row">

        <input
          type="checkbox"
          value="${escapeHtml(v)}"
          ${selectedSet.has(v) ? "checked" : ""}
        >

        <span title="${escapeHtml(v)}">
          ${escapeHtml(v)}
        </span>

      </label>

      `
    ).join("");


  container
    .querySelectorAll(
      'input[type="checkbox"]'
    )
    .forEach(
      input => {

        input.addEventListener(
          "change",
          onFilterChanged
        );

      }
    );

}


function refreshAllFilters(){

  const selections =
    allSelections();


  Object.keys(
    FILTERS
  ).forEach(
    filterName => {

      const available =
        availableValues(
          filterName,
          selections
        );

      const selected =
        selections[
          filterName
        ];


      let values;


      if(
        filterName === "month"
      ){

        values =
          MONTHS.filter(
            m =>
              available.includes(m)
              ||
              selected.includes(m)
          );

      }else{

        values =
          [
            ...new Set(
              [
                ...selected,
                ...available
              ]
            )
          ].sort(
            (a,b) =>
              a.localeCompare(
                b,
                "es"
              )
          );

      }


      renderFilter(
        filterName,
        values,
        selected
      );

    }
  );


  applySearchBoxes();
  updateFilterSummaries();

}

function updateFilterSummaries(){
  const selections = allSelections();
  Object.keys(FILTERS).forEach(name => {
    const node = document.querySelector(`[data-choice="${name}"]`);
    if(!node) return;
    const values = selections[name] || [];
    node.textContent = values.length ? (values.length === 1 ? (MONTH_LABEL[values[0]] || values[0]) : `${values.length} seleccionados`) : "Todos";
  });
}

function initializeFilters(){

  const empty = {

    month:[],
    line:[],
    equipment:[],
    system:[],
    justification:[],
    criticality:[],
    frequency:[], sap:[]

  };


  Object.keys(
    FILTERS
  ).forEach(
    name => {

      renderFilter(

        name,

        availableValues(
          name,
          empty
        ),

        []

      );

    }
  );

}


function onFilterChanged(){

  page = 1;

  refreshAllFilters();

  renderDashboard();

}


/* ======================================================
   BUSCADORES
   ====================================================== */

function filterVisible(
  containerId,
  inputId
){

  const input =
    $(inputId);


  if(
    !input
  ){
    return;
  }


  const search =
    normKey(
      input.value
    );


  $$(
    `#${containerId} .check-row`
  ).forEach(
    row => {

      row.style.display =

        normKey(
          row.innerText
        ).includes(
          search
        )

        ? ""

        : "none";

    }
  );

}


function applySearchBoxes(){

  filterVisible(
    "filterLine",
    "#searchLine"
  );

  filterVisible(
    "filterEquipment",
    "#searchEquipment"
  );

  filterVisible(
    "filterSystem",
    "#searchSystem"
  );

}


/* ======================================================
   LIMPIAR
   ====================================================== */

function clearFilters(){

  $$(
    ".filters-card input[type=checkbox]"
  ).forEach(
    x =>
      x.checked = false
  );


  $("#searchLine").value = "";

  $("#searchEquipment").value = "";

  $("#searchSystem").value = "";


  onlyMissing = false;
  includeWithoutMonth=false;
  if($("#includeWithoutMonth")) $("#includeWithoutMonth").checked=false;
  $$("#filterSap input").forEach(x=>x.checked=false);


  $("#btnOnlyMissing")
    .textContent =
      "Ver faltantes";


  page = 1;


  refreshAllFilters();

  renderDashboard();

}


