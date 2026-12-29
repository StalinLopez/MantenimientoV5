// =====================================================
// CALCULOS DEL MODULO WCM PREVENTIVO
// =====================================================
// Funciones puras: no consultan la API ni tocan la pagina.
// SAP solo SUGIERE. La marca final la pone la persona que revisa.

// Mismas claves que CRITERIOS en Backend/wcmPreventivo/getRevisiones.py
// na: true = la persona puede marcar "No aplica"
const CRITERIOS = [
  { id: 'repuestos',     fase: 'Planificación', nombre: 'Repuestos y materiales por actividad', fuente: 'MB51', na: true },
  { id: 'frecuencia',    fase: 'Planificación', nombre: 'Frecuencia por actividad',             fuente: 'IP18 · IW39' },
  { id: 'manoObra',      fase: 'Planificación', nombre: 'Tipo de mano de obra',                 fuente: 'IW39' },
  { id: 'horas',         fase: 'Planificación', nombre: 'Tiempo por mano de obra',              fuente: 'IW49N · IW47' },
  { id: 'paro',          fase: 'Planificación', nombre: 'Tiempo de paro necesario',             fuente: 'IW39 · IW49N', na: true },
  { id: 'costo',         fase: 'Planificación', nombre: 'Costo por actividad',                  fuente: 'IW39' },
  { id: 'instrucciones', fase: 'Planificación', nombre: 'Instrucciones clave',                  fuente: 'IW49N' },
  { id: 'fecha',         fase: 'Ejecución',     nombre: 'Fecha de ejecución en tolerancia',     fuente: 'IW39 · IW47' },
  { id: 'notifClara',    fase: 'Ejecución',     nombre: 'Notificación clara y concisa',         fuente: 'IW47' },
  { id: 'notifTiempo',   fase: 'Ejecución',     nombre: 'Notificación a tiempo',                fuente: 'IW47' },
  { id: 'reserva',       fase: 'Ejecución',     nombre: 'Reserva de repuestos y materiales',    fuente: 'MB25 · MB51', na: true },
  { id: 'evidenciaUso',  fase: 'Ejecución',     nombre: 'Impacto y evidencia de uso',           fuente: 'MB51 · MM60', na: true }
];

const PARAMETROS_DEFECTO = {
  toleranciaDias: 3,     // dias despues de la fecha planificada para ejecutar y notificar
  toleranciaHoras: 20,   // ± % entre horas planificadas y notificadas
  gruposInsumos: ['MGR002', 'MGR055'],
  palabrasInsumos: ['TRAPO', 'PAÑO', 'WAIPE', 'LUBRICANTE', 'GRASA', 'ACEITE', 'PENETRANTE', 'LIMPIADOR', 'DESENGRASANTE', 'THINER'],
  lineasCriticas: []
};

// Estado de la instalacion en IW39 -> el equipo necesita paro
const NECESITA_PARO = { 0: true, 1: false };

// Una actividad de 1 dia en IW49N = 24 horas de paro
const HORAS_PARO_POR_DIA = 24;


// Clases de actividad PM autonomas
const ACTIVIDADES_AUTONOMAS = ['100', '101', '102'];

// Palabras que por si solas no describen el trabajo realizado
const PALABRAS_GENERICAS = new Set((
  'EJECUTA EJECUTO EJECUTADO EJECUTADA REALIZA REALIZO REALIZADO REALIZADA REALIZAN HACE HIZO ORDEN ACTIVIDAD ' +
  'TRABAJO TAREA MANTENIMIENTO MTTO SIN NOVEDAD NOVEDADES UNA DOS TRES HORA HORAS 1HORA DEL LOS LAS ESTA ESTE CON POR ' +
  'PARA QUE COMPLETO COMPLETADO TERMINADO FINALIZADO CUMPLIDO QUEDA QUEDO'
).split(' '));


// ---------- Utilidades ----------

const redondear = v => Math.round((v + Number.EPSILON) * 100) / 100;

// Fechas SAP como AAAA-MM-DD: Date.parse las lee en UTC, sin saltos de zona horaria
const diasEntre = (desde, hasta) =>
  Math.round((Date.parse(hasta.slice(0, 10)) - Date.parse(desde.slice(0, 10))) / 86400000);

const normalizar = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();

const fechaCorta = f => f ? f.slice(0, 10).split('-').reverse().join('/') : '—';

// Numero con coma decimal para los textos
const conComa = v => String(v).replace('.', ',');

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;


// ---------- Notificaciones (IW47) ----------

function horasNotificacion(n) {
  const trabajo = Number(n.trabajo_real) || 0;
  return n.unidad_trab_real === 'MIN' ? trabajo / 60 : trabajo;
}

// Resume las notificaciones validas de una orden (sin anuladas ni canceladas)
function resumirNotificaciones(notificaciones) {
  const validas = notificaciones.filter(n => !n.anulado && !n.confirmacion_cancelada);
  const fechas = campo => validas.map(n => n[campo]).filter(Boolean).sort();

  return {
    validas,
    inicio: fechas('fecha_inicio_ejecucion')[0] || '',
    fin: fechas('fecha_fin_ejecucion').at(-1) || '',
    creada: fechas('creado_el').at(-1) || '',
    horas: redondear(validas.reduce((s, n) => s + horasNotificacion(n), 0)),
    puestos: [...new Set(validas.map(n => n.pto_trab_real).filter(Boolean))],
    textos: [...new Set(validas.map(n => (n.texto_notificacion || '').trim()).filter(Boolean))]
  };
}

// Clara = al menos 2 palabras que digan algo concreto del trabajo
function textoEsClaro(texto) {
  return normalizar(texto).split(/[^A-Z0-9]+/)
    .filter(p => p.length > 2 && !/^\d+$/.test(p) && !PALABRAS_GENERICAS.has(p)).length >= 2;
}

// "No se realiza por...", "no se puede realizar..."
const diceNoRealizado = texto => /\bNO SE (REALIZ|EJECUT|PUED|PUDO|HIZO|HACE)/.test(normalizar(texto));


// ---------- Materiales (MB51 y MM60) ----------

function esInsumoBasico(descripcion, grupo, parametros) {
  if (parametros.gruposInsumos.includes(grupo)) return true;

  // Solo al inicio del texto: "ACEITE 15W40" es insumo, "FILTRO DE ACEITE" no
  const texto = normalizar(descripcion);
  return parametros.palabrasInsumos.some(p => {
    const palabra = normalizar(p);
    return texto === palabra || texto.startsWith(palabra + ' ');
  });
}

// En MB51 la salida (261) llega negativa y la devolucion (262) positiva:
// cantidad neta usada = -(suma de cantidades)
function resumirMateriales(movimientos, precios, parametros) {
  const porMaterial = new Map();

  for (const m of movimientos) {
    const fila = porMaterial.get(m.material) || { material: m.material, descripcion: m.texto_breve_material || '', cantidad: 0 };
    fila.cantidad -= m.cantidad || 0;
    porMaterial.set(m.material, fila);
  }

  const lista = [...porMaterial.values()].map(f => {
    const p = precios.get(f.material);
    const precio = p && p.precio != null ? p.precio / (p.cantidad_base || 1) : null;
    const cantidad = Math.round(f.cantidad * 1000) / 1000;
    return {
      ...f,
      cantidad,
      precio,
      costo: precio == null ? null : redondear(precio * cantidad),
      insumo: esInsumoBasico(f.descripcion, p?.grupo_articulos, parametros)
    };
  });

  const usados = lista.filter(m => m.cantidad > 0);
  return {
    lista,
    usados: usados.length,
    repuestos: usados.filter(m => !m.insumo).length,
    sinPrecio: usados.filter(m => !m.precio).length,
    costo: redondear(lista.reduce((s, m) => s + (m.costo || 0), 0))
  };
}


// ---------- Frecuencia ----------

// Mediana de dias entre fechas planificadas distintas de la misma actividad
function frecuenciaObservada(fechas) {
  const unicas = [...new Set(fechas)].sort();
  if (unicas.length < 2) return null;
  const saltos = unicas.slice(1).map((f, i) => diasEntre(unicas[i], f)).sort((a, b) => a - b);
  const mitad = saltos.length >> 1;
  return Math.round(saltos.length % 2 ? saltos[mitad] : (saltos[mitad - 1] + saltos[mitad]) / 2);
}


// ---------- Evidencia y sugerencia por caracteristica ----------

// Dice por que una orden no tiene materiales netos en MB51:
//   'conSalidas'    si uso materiales
//   'devueltas'     retiro materiales, pero los devolvio todos
//   'sinEjecutar'   el trabajo aun no se hace
//   'sinCobertura'  MB51 no tiene datos cargados para las fechas del trabajo
//   'sinSalidas'    el trabajo se hizo sin sacar nada del almacen
function estadoSalidas({ materiales, ejecutada, inicio, fin, cubreMB51 }) {
  if (materiales.usados) return 'conSalidas';
  if (materiales.lista.length) return 'devueltas';
  if (!ejecutada) return 'sinEjecutar';
  return fin && cubreMB51(inicio, fin) ? 'sinSalidas' : 'sinCobertura';
}

const TEXTO_SALIDAS = {
  devueltas: 'Todo lo que se retiró del almacén con esta orden se devolvió.',
  sinEjecutar: 'La orden aún no se ejecuta y no tiene salidas de almacén en MB51.',
  sinCobertura: 'No se puede saber si hubo salidas de almacén: MB51 no tiene datos cargados para las fechas de este trabajo.',
  sinSalidas: 'No se realizó ninguna salida de repuestos del almacén para este trabajo.'
};

const REVISAR_HORAS = 'Se recomienda revisar las horas de trabajo.';

// plan = total de horas de las actividades de la orden en IW49N:
//   { actividades, horas, dias, sinConvertir, conTexto }, o null si no se pudo consultar
// Los dias no estan incluidos en las horas
// Devuelve el tiempo como texto y, si no se puede usar, que falta
function tiempoPlanificado(plan) {
  if (!plan) return { tiempo: 'sin dato', falta: 'No se pudo consultar IW49N.' };
  if (!plan.actividades) return { tiempo: 'sin dato', falta: 'La orden no tiene actividades cargadas de IW49N.' };
  if (plan.sinConvertir) return {
    tiempo: 'sin dato',
    falta: `Hay ${plural(plan.sinConvertir, 'actividad', 'actividades')} con duración, pero sin una unidad de tiempo válida en IW49N.`,
    motivo: 'Alguna actividad tiene duración, pero no una unidad de tiempo válida en IW49N.'
  };
  return { tiempo: `${conComa(plan.horas)} h (${plural(plan.actividades, 'actividad', 'actividades')} en IW49N)` };
}

const SIN_TIEMPO_PLAN = 'La orden tiene actividades en IW49N, pero suman 0 horas.';

// Las funciones evaluar... devuelven [sugerencia, texto, motivo]. El motivo es el
// texto sin los datos de la orden: sirve para agrupar. Si falta, es el mismo texto.

// Las instrucciones clave son los procedimientos: el texto de cada actividad
function evaluarInstrucciones(plan) {
  if (!plan) return ['revisar', 'No se pudieron consultar los procedimientos de IW49N.'];
  if (!plan.actividades) return ['no', 'La orden no tiene ninguna actividad en IW49N.'];
  if (!plan.conTexto) return ['no', `Las actividades de la orden (${plan.actividades}) no tienen texto en IW49N.`, 'Las actividades de la orden no tienen texto en IW49N.'];
  return ['cumple', `La orden tiene ${plural(plan.conTexto, 'procedimiento', 'procedimientos')} en IW49N.`];
}

// El tiempo de paro es la suma de las duraciones de las actividades
function evaluarParo(estado, plan) {
  if (!estado) return ['revisar', 'La orden no tiene estado de la instalación en IW39. Compruebe en SAP si necesita paro.'];
  const dato = `Estado de la instalación en IW39: ${estado}`;
  if (!(estado in NECESITA_PARO)) return ['revisar', `${dato}. Solo se conocen los estados 0 (necesita paro) y 1 (no necesita paro).`,
    'El estado de la instalación en IW39 no es 0 ni 1.'];
  if (!NECESITA_PARO[estado]) return ['cumple', `${dato}, no necesita paro.`];

  const dias = plan?.dias || 0;
  const horas = plan && redondear(plan.horas + dias * HORAS_PARO_POR_DIA);
  const { tiempo, falta, motivo = falta } = tiempoPlanificado(plan && { ...plan, horas });
  const texto = `${dato}, necesita paro. Tiempo de paro: ${tiempo}.${dias && !falta ? ` Cada día cuenta como ${HORAS_PARO_POR_DIA} horas.` : ''}`;
  if (falta) return ['revisar', `${texto} ${falta}`, `Necesita paro. ${motivo}`];
  return horas ? ['cumple', texto]
    : ['no', `${texto} La orden no tiene tiempo de paro planificado. ${REVISAR_HORAS}`, `Necesita paro. ${SIN_TIEMPO_PLAN}`];
}

// El texto siempre muestra las horas planificadas y las notificadas
function evaluarHoras(plan, notificadas, tolerancia) {
  // Un dia de paro no es un dia de trabajo: falta acordar cuantas horas tiene
  if (plan?.dias && !plan.sinConvertir) return ['revisar',
    `Horas planificadas: ${conComa(plan.horas)} h y ${conComa(plan.dias)} ${plan.dias === 1 ? 'día' : 'días'} en IW49N. Horas notificadas: ${conComa(notificadas)} h. ` +
    'Falta definir cuántas horas de trabajo tiene un día.',
    'Hay actividades en días: falta definir cuántas horas de trabajo tiene un día.'];

  const { tiempo, falta, motivo } = tiempoPlanificado(plan);
  const texto = `Horas planificadas: ${tiempo}. Horas notificadas: ${conComa(notificadas)} h.`;

  if (falta) return ['revisar', `${texto} ${falta}`, motivo || falta];
  if (!plan.horas) return ['no', `${texto} La orden no tiene tiempo planificado. ${REVISAR_HORAS}`, SIN_TIEMPO_PLAN];
  if (!(notificadas > 0)) return ['revisar', `${texto} Aún no hay horas para comparar.`, 'La orden no tiene horas notificadas en IW47.'];

  const diferencia = redondear(notificadas - plan.horas);
  const detalle = `${texto} Diferencia: ${diferencia > 0 ? '+' : ''}${conComa(diferencia)} h (${Math.round(Math.abs(diferencia) / plan.horas * 100)} %), tolerancia ± ${tolerancia} %.`;
  return Math.abs(diferencia) <= redondear(plan.horas * tolerancia / 100)
    ? ['cumple', detalle]
    : ['no', `${detalle} ${REVISAR_HORAS}`, `Se notificaron ${diferencia > 0 ? 'más' : 'menos'} horas que las planificadas, fuera de la tolerancia.`];
}

// Devuelve { criterio: { sugerencia: 'cumple' | 'no' | 'na' | 'revisar', texto, motivo } }
// 'revisar' = las APIs no traen el dato completo; lo comprueba la persona
function evaluarEvidencia({ orden, posicion, notif, materiales, frecuencia, hoy, cubreMB51, horasPlan }, parametros) {
  const r = {};
  const poner = (id, sugerencia, texto, motivo = texto) => { r[id] = { sugerencia, texto, motivo }; };

  const ejecutada = orden.estadoOrden === 'ORDEN CERRADA' || orden.estadoOrden === 'ORDEN NOTIFICADA';
  const plan = orden.fechaPlanilla;

  const fin = notif.fin || (ejecutada ? orden.fechaFin : '');
  const salidas = estadoSalidas({
    materiales, ejecutada, inicio: notif.inicio || fin, fin, cubreMB51
  });

  // PLANIFICACION
  // Cumple si la orden genero salidas de almacen, aunque se devolvieran, o si se
  // ejecuto sin necesitarlas. Sin ejecutar o sin datos de MB51 aun no se sabe
  if (salidas === 'conSalidas') poner('repuestos', 'cumple',
    `La orden generó salidas de almacén en MB51: ${plural(materiales.usados, 'material', 'materiales')}.`);
  else poner('repuestos', salidas === 'devueltas' || salidas === 'sinSalidas' ? 'cumple' : 'revisar', TEXTO_SALIDAS[salidas]);

  if (!posicion?.estrategia) poner('frecuencia', 'no', 'El plan no tiene estrategia de frecuencia en IP18.');
  else poner('frecuencia', 'cumple', `Plan ${orden.planMantPrev}, estrategia ${posicion.estrategia}. ` +
    (frecuencia ? `Se programa cada ${plural(frecuencia, 'día', 'días')} aprox.` : 'Sin otra fecha para calcular el intervalo.'));

  if (!orden.responsable || orden.responsable === 'SIN RESPONSABLE') poner('manoObra', 'no', 'La orden no tiene puesto de trabajo.');
  else poner('manoObra', 'cumple', `Puesto de trabajo ${orden.responsable}.`);

  poner('horas', ...evaluarHoras(horasPlan, notif.horas, parametros.toleranciaHoras));

  poner('paro', ...evaluarParo(orden.estadoInstalacion, horasPlan));

  if (orden.costoPlan > 0) poner('costo', 'cumple', `Costo planificado en IW39: $ ${conComa(orden.costoPlan.toFixed(2))}.`);
  else poner('costo', 'no', 'El costo planificado en IW39 está en cero.');

  poner('instrucciones', ...evaluarInstrucciones(horasPlan));

  // EJECUCION
  // Ejecutar y notificar antes de la fecha planificada tambien cumple
  const limite = parametros.toleranciaDias;
  const textoLimite = `Límite: ${plural(limite, 'día', 'días')} después de la fecha planificada.`;
  const cuando = d => d === 0 ? 'el mismo día' : `${plural(Math.abs(d), 'día', 'días')} ${d > 0 ? 'después' : 'antes'}`;
  const vencida = plan && diasEntre(plan, hoy) > limite;
  const dias = plan && fin ? diasEntre(plan, fin) : null;

  if (dias != null) {
    poner('fecha', dias <= limite ? 'cumple' : 'no',
      `Plan ${fechaCorta(plan)}, ejecutada ${fechaCorta(fin)} (${cuando(dias)}). ${textoLimite}`,
      'Ejecutada después del límite de días.');
  } else if (ejecutada) {
    poner('fecha', 'revisar', 'La orden figura terminada, pero falta alguna de las fechas.');
  } else if (vencida) {
    poner('fecha', 'no', `Planificada para el ${fechaCorta(plan)} y sin ejecutar.`, 'Ya pasó la fecha planificada y la orden sigue sin ejecutar.');
  } else {
    poner('fecha', 'revisar', `Planificada para el ${fechaCorta(plan)}. Aún está dentro del plazo.`, 'Sin ejecutar, aún dentro del plazo.');
  }

  if (!notif.validas.length) {
    // La orden puede tener notificaciones que no entraron en la consulta del mes
    const fuera = orden.existeIW47;
    const texto = fuera
      ? 'Notificada fuera del periodo consultado. Abra la orden para ver el detalle.'
      : 'La orden no tiene notificaciones en IW47.';
    poner('notifClara', fuera ? 'revisar' : 'no', texto);
    if (fuera || vencida) poner('notifTiempo', fuera ? 'revisar' : 'no', texto);
    else poner('notifTiempo', 'revisar', `Planificada para el ${fechaCorta(plan)}. Aún está dentro del plazo para notificar.`,
      'Sin notificar, aún dentro del plazo.');
  } else {
    const citas = `“${notif.textos.join('” · “')}”`;
    if (!notif.textos.length) poner('notifClara', 'no', 'La notificación no tiene texto.');
    else if (notif.textos.some(diceNoRealizado)) poner('notifClara', 'revisar', `${citas}. El texto indica que el trabajo no se hizo.`,
      'El texto de la notificación indica que el trabajo no se hizo.');
    else if (notif.textos.some(textoEsClaro)) poner('notifClara', 'cumple', citas);
    else poner('notifClara', 'no', `${citas}. No dice qué trabajo se hizo.`, 'El texto de la notificación no dice qué trabajo se hizo.');

    // Con varias notificaciones cuenta la ultima
    if (!plan || !notif.creada) poner('notifTiempo', 'revisar', 'Falta la fecha planificada o la de creación de la notificación.');
    else {
      const demora = diasEntre(plan, notif.creada);
      poner('notifTiempo', demora <= limite ? 'cumple' : 'no',
        `Plan ${fechaCorta(plan)}, notificada ${fechaCorta(notif.creada)} (${cuando(demora)}). ${textoLimite}`,
        'Notificada después del límite de días.');
    }
  }

  if (salidas !== 'conSalidas') {
    const texto = TEXTO_SALIDAS[salidas];
    poner('reserva', 'revisar', `${texto} Si el trabajo no necesitó reserva, marque No aplica.`, texto);
    poner('evidenciaUso', salidas === 'sinSalidas' ? 'cumple' : 'revisar', texto);
  } else {
    poner('reserva', 'revisar',
      `${plural(materiales.usados, 'material retirado', 'materiales retirados')} con esta orden. Confirme la reserva en MB25.`,
      'La orden retiró materiales. Falta confirmar la reserva en MB25.');
    if (materiales.repuestos) poner('evidenciaUso', 'cumple',
      `${plural(materiales.repuestos, 'repuesto', 'repuestos')} de ${plural(materiales.usados, 'material usado', 'materiales usados')} en MB51.`);
    else poner('evidenciaUso', 'no', 'Solo se usaron insumos básicos (trapos, lubricantes o limpieza).');
  }

  return { criterios: r, fin, dias, salidas };
}


// ---------- Resultado de las revisiones ----------

// Una orden cumple cuando todo esta marcado y nada quedo en "No cumple"
function resultadoRevision(revision) {
  if (!revision) return { estado: 'fuera', marcadas: 0 };
  const marcas = CRITERIOS.map(c => revision.marcas[c.id]).filter(Boolean);
  const estado = marcas.length < CRITERIOS.length ? 'pendiente' : marcas.includes('no') ? 'no' : 'cumple';
  return { estado, marcadas: marcas.length };
}

function resumenRevisiones(revisiones) {
  const estados = revisiones.map(r => resultadoRevision(r).estado);
  const cumplen = estados.filter(e => e === 'cumple').length;
  const revisadas = cumplen + estados.filter(e => e === 'no').length;
  return { muestra: estados.length, revisadas, cumplen };
}
