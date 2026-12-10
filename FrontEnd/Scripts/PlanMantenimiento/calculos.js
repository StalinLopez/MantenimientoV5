function txt(v){
  if(v === null || v === undefined) return "";
  const s = String(v).trim();

  if([
    "0","0.0","#REF!","#N/A","N/A","NULL","UNDEFINED"
  ].includes(s.toUpperCase())){
    return "";
  }

  return s;
}

function num(v){
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function normalizeSpaces(v){
  return txt(v)
    .replace(/\s+/g," ")
    .trim();
}

function normKey(v){
  return normalizeSpaces(v)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g,"")
    .replace(/[._-]+/g," ")
    .replace(/\s+/g," ")
    .trim()
    .toUpperCase();
}

function field(r,...keys){
  for(const k of keys){
    if(Object.prototype.hasOwnProperty.call(r,k)){
      return r[k];
    }
  }

  return null;
}


/* ======================================================
   NOMBRES NORMALIZADOS
   ====================================================== */

function lineOf(r){

  let k = normKey(field(r,"LINEA"));

  const aliases = {

    "SIPA16":"SIPA 16",
    "SIPA 16":"SIPA 16",

    "SIPA20":"SIPA 20",
    "SIPA 20":"SIPA 20",

    "EVO20":"EVO 20",
    "EVO 20":"EVO 20",

    "KOMPAS":"KOMPASS",
    "KOMPASS":"KOMPASS",

    "BIDON":"BIDON",
    "GALON":"GALON",

    "SOPLADORA SFR16":"SOPLADORA SFR 16",
    "SOPLADORA SFR 16":"SOPLADORA SFR 16",

    "SOPLADORA SIAPI20":"SOPLADORA SIAPI 20",
    "SOPLADORA SIAPI 20":"SOPLADORA SIAPI 20",

    "SOPLADORA SBO 12":"SOPLADORA SBO12",
    "SOPLADORA SBO12":"SOPLADORA SBO12",

    "XTRA12":"XTRA 12",
    "XTRA 12":"XTRA 12"

  };

  return aliases[k] || k;
}


function equipOf(r){
  return normKey(field(r,"EQUIPO"));
}


function systemOf(r){
  return normKey(field(r,"SISTEMA"));
}


function justOf(r){

  let k = normKey(
    field(r,"JUSTIFICACION")
  );

  if(
    k === "SERVICIO" ||
    k === "SERVICIOS"
  ){
    return "SERVICIOS";
  }

  return k;
}


function critOf(r){

  let k = normKey(
    field(r,"CRITICIDAD")
  );

  if(k === "ALTA"){
    return "ALTO";
  }

  if(k === "MEDIA"){
    return "MEDIO";
  }

  if(k === "BAJA"){
    return "BAJO";
  }

  return k;
}


function freqOf(r){

  let k = normKey(
    field(r,"FRECUENCIA")
  );

  const aliases = {

    "BI MENSUAL":"BI-MENSUAL",
    "BIMENSUAL":"BI-MENSUAL",

    "BI ANUAL":"BI-ANUAL",
    "BIANUAL":"BI-ANUAL",

    "TRI ANUAL":"TRI-ANUAL",
    "TRIANUAL":"TRI-ANUAL",

    "CUATRI ANUAL":"CUATRI-ANUAL",
    "CUATRIANUAL":"CUATRI-ANUAL"

  };

  return aliases[k] || k;
}


/* ======================================================
   OTROS CAMPOS
   ====================================================== */

function getMonths(r){

  const values = [

    field(r,"MES_DE_INICIO"),

    field(
      r,
      "MES_DE_INTERVENCION_2"
    ),

    field(
      r,
      "MES_DE_INTERVENCION_3"
    ),

    field(
      r,
      "MES_DE_INTERVENCION_4"
    )

  ]
  .map(normKey)
  .filter(
    m => MONTHS.includes(m)
  );

  return [...new Set(values)];
}


function codeOf(r){
  return txt(
    field(r,"CODIGO_SAP")
  );
}

function qtyOf(r){
  return num(
    field(r,"CANTIDAD")
  );
}

function unitOf(r){
  return num(
    field(r,"VALOR_UNITARIO")
  );
}

function totalOf(r){
  return num(
    field(r,"VALOR_TOTAL")
  );
}

function stockOf(r){

  return num(
    field(
      r,

      "DISPONIBLE_EN__ALMACÉN",

      "DISPONIBLE_EN_ALMACÉN",

      "DISPONIBLE_EN_ _ALMACÉN",

      "DISPONIBLE_EN_ALMACEN"
    )
  );

}


function occurrenceCount(
  row,
  selectedMonths
){

  const months =
    getMonths(
      row
    );


  if(
    selectedMonths.length
  ){

    return months.filter(
      m =>
        selectedMonths.includes(m)
    ).length;

  }


  return months.length;

}


function filteredRows(){

  const selections =
    allSelections();


  return rawData

    .filter(
      row =>
        matchesAll(
          row,
          selections
        )
    )

    .map(
      row => ({
        r:row,
        occ:
          occurrenceCount(
            row,
            selections.month
          )
      })
    )

    .filter(
      x =>
        x.occ > 0 || (includeWithoutMonth && !selections.month.length)
    )

    .filter(
      x => {

        if(
          !onlyMissing
        ){
          return true;
        }

        return (
          stockOf(
            x.r
          )
          <
          qtyOf(
            x.r
          ) * x.occ
        );

      }
    );

}


function statusFor(
  r,
  occ
){

  const demand =
    qtyOf(r) * occ;

  const stock =
    stockOf(r);


  if(
    demand <= 0
  ){

    return {
      label:"N/A",
      class:"badge-gray"
    };

  }


  if(
    stock >= demand
  ){

    return {
      label:"DISPONIBLE",
      class:"badge-green"
    };

  }


  if(
    stock > 0
  ){

    return {
      label:"PARCIAL",
      class:"badge-amber"
    };

  }


  return {
    label:"SIN STOCK",
    class:"badge-red"
  };

}


function monthlyData(){

  const selections =
    allSelections();


  const withoutMonth = {
    ...selections,
    month:[]
  };


  const base =
    rawData.filter(
      row =>
        matchesAll(
          row,
          withoutMonth
        )
    );


  return MONTHS.map(
    month =>

      base.reduce(

        (sum,row) =>
          sum
          +
          (
            getMonths(row)
              .includes(month)

              ? totalOf(row)

              : 0
          ),

        0

      )

  );

}



function calculateKpis(filtered,selections){
  const withoutMonth={...selections,month:[]};
  const filteredValue=filtered.reduce((sum,x)=>sum+totalOf(x.r)*x.occ,0);
  const annualValue=rawData.filter(r=>matchesAll(r,withoutMonth)).reduce((sum,r)=>sum+totalOf(r)*getMonths(r).length,0);
  const monthsWithDemand=new Set();
  filtered.forEach(({r})=>getMonths(r).forEach(m=>{if(!selections.month.length||selections.month.includes(m)) monthsWithDemand.add(m);}));
  return {filteredValue,annualValue,monthsWithDemand:monthsWithDemand.size};
}
function calculateCriticality(filtered){
  const result={}; for(const {r,occ} of filtered){const k=critOf(r)||"SIN ASIGNAR";result[k]=(result[k]||0)+totalOf(r)*occ;} return result;
}
