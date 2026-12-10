const DATA_URL = "/Scripts/PlanMantenimiento/data_plan_mantenimiento.json";

const MONTHS = [
  "ENERO","FEBRERO","MARZO","ABRIL","MAYO","JUNIO",
  "JULIO","AGOSTO","SEPTIEMBRE","OCTUBRE","NOVIEMBRE","DICIEMBRE"
];

const MONTH_LABEL = {
  ENERO:"Ene", FEBRERO:"Feb", MARZO:"Mar", ABRIL:"Abr",
  MAYO:"May", JUNIO:"Jun", JULIO:"Jul", AGOSTO:"Ago",
  SEPTIEMBRE:"Sep", OCTUBRE:"Oct", NOVIEMBRE:"Nov", DICIEMBRE:"Dic"
};

let rawData = [];
let page = 1;
let pageSize = 20;
let onlyMissing = false;
let monthlyChart = null;
let justificationChart = null;

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];


let includeWithoutMonth = false;
