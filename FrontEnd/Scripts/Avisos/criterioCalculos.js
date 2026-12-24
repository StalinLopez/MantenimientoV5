// =====================================================
// CALCULOS DEL CRITERIO SEMANAL DE AVISOS
// =====================================================
// Funciones puras: no consultan la API ni tocan la pagina.
// Usa MINIMO_CUMPLIMIENTO, PUNTAJE_MAXIMO y sumarDias de WCM Preventivo.
// SAP solo SUGIERE. La marca final la pone la persona que revisa.

// Clases de aviso de la planta: ZS = avería, ZA = solicitud de mantenimiento.
// La API de la IW28 las entrega como clasificación.
const CLASES_AVISO = { Emergente: 'Avería', Correctivo: 'Solicitud de mantenimiento' };

// Datos que necesita un aviso para poder gestionarlo.
// La IW28 no trae el equipo: se revisa la ubicación técnica.
const DATOS_AVISO = [
  { nombre: 'Clase: avería o solicitud', falta: a => !a.clase },
  { nombre: 'Descripción', falta: a => !a.descripcion.trim() },
  { nombre: 'Descripción 1', falta: a => !a.descripcion1.trim() },
  { nombre: 'Descripción 2', falta: a => !a.descripcion2.trim() },
  { nombre: 'Ubicación técnica', falta: a => !a.ubicacion_tecnica },
  { nombre: 'Prioridad', falta: a => !a.prioridad },
  { nombre: 'Autor del aviso', falta: a => !a.autor },
  { nombre: 'Puesto de trabajo', falta: a => !a.puesto_trabajo_resp },
  { nombre: 'Fecha del aviso', falta: a => !a.fecha_Aviso },
  { nombre: 'Hora de creación', falta: a => !a.hora_creacion }
];

// Lunes de la semana de una fecha AAAA-MM-DD
const lunesDe = fecha => sumarDias(fecha, -((new Date(fecha).getUTCDay() + 6) % 7));

// Une la IW28 con su estado de atencion (IW39 e IW47)
function unirAvisos(avisos, tiempos) {
  const porAviso = new Map(tiempos.map(t => [t.notificacion, t]));
  return avisos.map(aviso => {
    const a = { ...aviso, clase: CLASES_AVISO[aviso.clasificacion] || '' };
    const t = porAviso.get(String(a.notificacion).trim());
    if (typeof t?.atendido !== 'boolean') throw new Error('La API de estado de tiempo no está actualizada. Intente otra vez en unos minutos.');
    const fecha = a.fecha_Aviso.split('/').reverse().join('-');
    return {
      ...a, fecha,
      semana: fecha && lunesDe(fecha),
      atendido: t.atendido,
      estadoTiempo: t.estadoTiempo,
      horasPermitidas: t.horasPermitidas,
      horasAbierto: t.horasAbierto,
      faltantes: DATOS_AVISO.filter(d => d.falta(a)).map(d => d.nombre)
    };
  });
}

// Primero la prioridad mas alta (1, 2, 3...) y, dentro de ella, el mas antiguo.
// Los avisos sin prioridad van al final.
const porPrioridad = (a, b) =>
  !a.prioridad - !b.prioridad
  || a.prioridad.localeCompare(b.prioridad, 'es', { numeric: true })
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
