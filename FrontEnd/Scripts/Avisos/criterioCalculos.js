// =====================================================
// CALCULOS DEL CRITERIO SEMANAL DE AVISOS
// =====================================================
// Funciones puras: no consultan la API ni tocan la pagina.
// Usa MINIMO_CUMPLIMIENTO, PUNTAJE_MAXIMO y sumarDias de WCM Preventivo.
// SAP solo SUGIERE. La marca final la pone la persona que revisa.

// Clases de aviso de la planta: ZS = avería, ZA = solicitud de mantenimiento.
// La API de la IW28 las entrega como clasificación. Primero se atiende la de
// menor plazo. Cualquier otra clase es un aviso mal levantado, del formato
// anterior de SAP: no tiene plazo y queda fuera del cálculo de atención.
// Los plazos son los de PLAZOS en Backend/avisos/getEstadoTiempo.py
const CLASES_AVISO = {
  Emergente: { nombre: 'Avería', prioridad: 1, plazo: 24 },
  Correctivo: { nombre: 'Solicitud de mantenimiento', prioridad: 2, plazo: 72 }
};
const MAL_LEVANTADO = { nombre: 'Mal levantado', prioridad: 3, plazo: null };

// Datos obligatorios para poder gestionar un aviso.
// La IW28 no trae el equipo: se revisa la ubicación técnica.
// Trae tres columnas "Descripción": basta con que una tenga texto.
const DATOS_AVISO = [
  { nombre: 'Ubicación técnica', falta: a => !a.ubicacion_tecnica },
  { nombre: 'Descripción', falta: a => ![a.descripcion, a.descripcion1, a.descripcion2].some(d => d.trim()) },
  { nombre: 'Prioridad', falta: a => !a.prioridad },
  { nombre: 'Autor del aviso', falta: a => !a.autor },
  { nombre: 'Puesto de trabajo', falta: a => !a.puesto_trabajo_resp }
];

// Lunes de la semana de una fecha AAAA-MM-DD
const lunesDe = fecha => sumarDias(fecha, -((new Date(fecha).getUTCDay() + 6) % 7));

// Une la IW28 con su estado de atencion (IW39 e IW47)
function unirAvisos(avisos, tiempos) {
  const porAviso = new Map(tiempos.map(t => [t.notificacion, t]));
  return avisos.map(aviso => {
    const a = { ...aviso, clase: CLASES_AVISO[aviso.clasificacion] || MAL_LEVANTADO };
    const t = porAviso.get(String(a.notificacion).trim());
    if (typeof t?.atendido !== 'boolean') throw new Error('La API de estado de tiempo no está actualizada. Intente otra vez en unos minutos.');
    const fecha = a.fecha_Aviso.split('/').reverse().join('-');
    return {
      ...a, fecha,
      area: areaDe(a.responsable),
      semana: fecha && lunesDe(fecha),
      atendido: t.atendido,
      estadoTiempo: t.estadoTiempo,
      horasAbierto: t.horasAbierto,
      faltantes: DATOS_AVISO.filter(d => d.falta(a)).map(d => d.nombre)
    };
  });
}

// Primero lo pendiente de menor plazo y, con el mismo plazo, lo mas antiguo:
// es lo mas vencido o lo mas cercano a vencer. Lo ya atendido va al final.
const porPrioridad = (a, b) =>
  a.atendido - b.atendido
  || a.clase.prioridad - b.clase.prioridad
  || (a.fecha + a.hora_creacion).localeCompare(b.fecha + b.hora_creacion);

const sugerir = (cumplen, base) => !base ? '' : cumplen / base >= MINIMO_CUMPLIMIENTO ? 'cumple' : 'no';

function resumirSemana(avisos) {
  const contar = estado => avisos.filter(a => a.estadoTiempo === estado).length;
  const completos = avisos.filter(a => !a.faltantes.length).length;
  const dentro = contar('DENTRO DE TIEMPO');
  // Los que siguen en plazo o no tienen fecha de fin todavia no se pueden evaluar
  const evaluables = dentro + contar('FUERA DE TIEMPO') + contar('VENCIDO');
  return {
    total: avisos.length,
    autores: new Set(avisos.map(a => a.autor).filter(Boolean)).size,
    atendidos: avisos.filter(a => a.atendido).length,
    completos, dentro, evaluables,
    // En la planta la anomalia se reporta creando el aviso: cada aviso es una anomalia
    sugerencias: { registro: avisos.length ? 'cumple' : '', informacion: sugerir(completos, avisos.length), atencion: sugerir(dentro, evaluables) }
  };
}

// Las entrevistas cumplen si se hizo al menos una y ninguna quedo en "No"
const resultadoEntrevistas = entrevistas =>
  !entrevistas.length ? '' : entrevistas.some(e => e.resultado === 'no') ? 'no' : 'cumple';

const PESO_SEMANAL = 6;   // peso del criterio en el checklist

// Regla del checklist: 3 = todo · 1 = sin las entrevistas · 0 = no cumple la evidencia.
// El checklist no define "informacion cumple, atencion no": no alcanza el 1, queda en 0.
function puntajeSemana({ informacion, atencion }, entrevistas) {
  if (informacion === 'no' || atencion === 'no') return 0;
  if (!informacion || !atencion) return null;
  return resultadoEntrevistas(entrevistas) === 'cumple' ? 3 : 1;
}
