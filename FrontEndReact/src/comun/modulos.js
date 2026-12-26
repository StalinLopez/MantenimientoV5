// Módulos del portal. El menú y las tarjetas del inicio salen de esta lista:
// para agregar un módulo, súmelo aquí y agregue su ruta en App.jsx.

export const MODULOS = [
  {
    ruta: '/avisos', texto: 'Control Avisos', titulo: 'Control de Avisos SAP', sigla: 'A',
    color: 'bg-azul', tinte: 'bg-azul-claro text-azul',
    icono: 'M6 9a6 6 0 0 1 12 0c0 6 2 8 2 8H4s2-2 2-8M10 21h4',
    descripcion: 'Seguimiento de avisos, estados, responsables, tiempos de notificación y detalle operativo.',
    puntos: ['Avisos abiertos y cerrados', 'Estado de tiempo', 'Seguimiento por responsable', 'Descarga de detalle']
  },
  {
    ruta: '/ordenes', texto: 'Control Órdenes', titulo: 'Control de Órdenes de Trabajo', sigla: 'OT',
    color: 'bg-[#05794c]', tinte: 'bg-[#def7eb] text-[#05794c]',
    icono: 'M15 5a4 4 0 0 0-4 5l-7 7 3 3 7-7a4 4 0 0 0 5-5l-3 2-2-2z',
    descripcion: 'Seguimiento de la programación, estado SAP y notificaciones de las órdenes de trabajo.',
    puntos: ['Programación publicada', 'Estados IW39 e IW47', 'Cumplimiento de notificación', 'Consulta y descarga de detalle']
  },
  {
    ruta: '/wcm', texto: 'WCM Preventivo', titulo: 'WCM Preventivo', sigla: 'WCM',
    color: 'bg-[#6b3fa0]', tinte: 'bg-[#efe6fa] text-[#6b3fa0]',
    icono: 'M12 3a5 5 0 1 0 0 10 5 5 0 0 0 0-10M9 12l-1 9 4-2 4 2-1-9',
    descripcion: 'Revisión mensual del checklist de mantenimiento preventivo a partir de una muestra de órdenes.',
    puntos: ['Muestra de órdenes del mes', 'Datos de SAP por característica', 'Fotos, PDA y acciones de mejora', 'Puntaje y reporte del mes'],
    paginas: [
      { ruta: '/wcm', texto: 'Resumen' },
      { ruta: '/wcm/ordenes', texto: 'Órdenes por verificar' },
      { ruta: '/wcm/parametros', texto: 'Fuentes y parámetros' }
    ]
  },
  {
    ruta: '/metrologia', texto: 'Metrología', titulo: 'Metrología', sigla: 'M',
    color: 'bg-[#0b7a75]', tinte: 'bg-[#dcf3f1] text-[#0b7a75]',
    icono: 'M4 17a8 8 0 1 1 16 0M12 17l4-6M3 21h18',
    descripcion: 'Cumplimiento mensual del plan de calibración de instrumentos de aire, vapor, frío, electricidad y agua.',
    puntos: ['Calibraciones en fecha según SAP', 'Certificados y etiquetas', 'Validación de Calidad o metrólogo', 'Puntaje WCM del mes']
  },
  {
    ruta: '/pendientes', texto: 'Pendientes', titulo: 'Gestión de Pendientes', sigla: 'P',
    color: 'bg-[#b04d08]', tinte: 'bg-[#fff0d9] text-[#b04d08]',
    icono: 'M9 4h6v3H9zM9 5H5v16h14V5h-4M9 12h6M9 16h6',
    descripcion: 'Registro y seguimiento de los trabajos pendientes de cada área, con su prioridad y costo.',
    puntos: ['Registro de nuevos pendientes', 'Estado y prioridad', 'Costo aproximado', 'Exportación a CSV']
  }
];
