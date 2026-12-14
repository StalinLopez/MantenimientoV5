// Lee evidencia del JSON; no consulta SAP en vivo ni infiere existencia por un número.
function sapBool(v) {
  if (v === true || v === false) return v;
  const t = normKey(v);
  return ["TRUE", "SI", "VERDADERO", "1"].includes(t)
    ? true
    : ["FALSE", "NO", "FALSO"].includes(t)
      ? false
      : null;
}

function sapId(v) {
  const t = txt(v);
  return /^\d+(?:\.0+)?$/.test(t) && Number(t) > 0
    ? t.replace(/\.0+$/, "").replace(/^0+/, "")
    : "";
}

function sapInfo(r) {
  const refs = [
    field(r, "PLAN_S4"),
    field(r, "PLAN_R4"),
    field(r, "PLAN_S4_2")
  ]
    .map(sapId)
    .filter(Boolean);

  const validated = sapId(field(r, "PLAN_SAP_VALIDADO"));
  const plan = validated || [...new Set(refs)].join(" / ");

  const exists = sapBool(field(r, "EXISTE_EN_SAP"));
  const center = sapBool(field(r, "PLAN_EN_EP00"));
  const ip24 = sapBool(field(r, "APARECE_IP24"));
  const tech = sapBool(field(r, "COINCIDE_POSICION_TECNICA"));
  const position24 = sapBool(field(r, "POSICION_COINCIDENTE_EN_IP24"));

  const original = txt(field(r, "VALIDACION_SAP"));
  const conflict = new Set(refs).size > 1 || normKey(original).includes("CONFLICTO");

  let state;
  const action = [];
  const missing = [];

  if (conflict) {
    state = "REFERENCIAS EN CONFLICTO";
    action.push("Reconciliar PLAN_S4, PLAN_R4 y PLAN_S4_2 con IP16/IP18");
  } else if (!plan) {
    state = "SIN REFERENCIA S4";
    action.push("Buscar el plan correcto en IP18 antes de crear uno; registrar PLAN_S4 si existe");
  } else if (exists === false) {
    state = "NO ENCONTRADO EN SAP";
    action.push("Verificar número y alcance de IP16; corregir referencia o crear el plan si corresponde");
  } else if (exists !== true) {
    state = "PENDIENTE DE VALIDAR";
    action.push("Cruzar PLAN_S4 con IP16/IP18 y actualizar JSON validado");
  } else if (center === false) {
    state = "FUERA DE EP00";
    action.push("Revisar centro de planificación y posición en IP18");
  } else if (tech === false) {
    state = "DIFERENCIA TÉCNICA";
    action.push("Revisar equipo, ubicación y hoja de ruta en la misma posición IP18");
  } else if (ip24 === true) {
    state = "EN SAP - EN IP24";
    if (position24 === false) {
      action.push("Revisar programación de la posición concreta en IP24");
    }
  } else if (ip24 === false) {
    state = "EN SAP - SIN REGISTRO IP24";
    action.push("Revisar ciclo, programación y filtros de IP24");
  } else {
    state = "EN SAP - PROGRAMACIÓN SIN VALIDAR";
    action.push("Consultar programación IP24");
  }

  if (!sapId(field(r, "CODIGO_EQUIPO")) && !txt(field(r, "UBICACION_TECNICA"))) {
    missing.push("Código de equipo o ubicación técnica");
  }
  if (!sapId(field(r, "HOJA_DE_RUTA"))) {
    missing.push("Grupo de hoja de ruta (si aplica)");
  }
  if (!txt(field(r, "TIPO_HOJA_RUTA"))) {
    missing.push("Tipo de hoja de ruta (si aplica)");
  }
  if (!txt(field(r, "CONTADOR_HOJA_RUTA", "CONT_GPO_HRUTA", "CONTADOR_GRUPO"))) {
    missing.push("Contador de hoja de ruta (si aplica)");
  }
  if (!txt(field(r, "SISTEMA"))) {
    missing.push("Descripción de actividad");
  }
  if (!freqOf(r)) {
    missing.push("Frecuencia/ciclo");
  }
  if (!getMonths(r).length) {
    missing.push("Mes de intervención / fecha de inicio a definir");
  }
  if (!plan && !conflict) {
    missing.unshift("Número de plan S/4 (una vez creado o identificado)");
  }

  if (exists !== true && !conflict) {
    action.push("Si no existe: definir centro, clase de orden, puesto de trabajo, ciclo/estrategia, posición y fecha de inicio; crear según tipo de plan en SAP");
  }
  if (exists === true && tech === null) {
    action.push("Validar posición técnica IP18");
  }
  if (exists === true && center === null) {
    action.push("Validar centro EP00");
  }
  if (exists === true && ip24 === true) {
    action.push("Confirmar fecha y posición programadas; IP24 no acredita ejecución");
  }

  return {
    plan,
    exists,
    center,
    ip24,
    tech,
    position24,
    state,
    missing,
    action,
    original,
    status: txt(field(r, "STATUS_PLAN_SAP")),
    positions: Array.isArray(r.POSICIONES_SAP_COINCIDENTES)
      ? r.POSICIONES_SAP_COINCIDENTES.join(", ")
      : txt(r.POSICIONES_SAP_COINCIDENTES)
  };
}

const sapStateCache = new WeakMap();

function sapState(r) {
  if (!sapStateCache.has(r)) {
    sapStateCache.set(r, sapInfo(r).state);
  }
  return sapStateCache.get(r);
}

function sapSummary(rows) {
  const counts = {
    total: rows.length,
    exists: 0,
    ip24: 0,
    review: 0
  };

  for (const r of rows) {
    const v = sapInfo(r);
    if (v.exists === true) counts.exists++;
    if (v.exists === true && v.ip24 === true) counts.ip24++;
    if (
      v.exists !== true ||
      v.center !== true ||
      v.tech !== true ||
      v.ip24 !== true ||
      v.position24 === false ||
      v.state === "REFERENCIAS EN CONFLICTO"
    ) {
      counts.review++;
    }
  }

  return counts;
}
