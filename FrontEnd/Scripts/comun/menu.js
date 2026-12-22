// =====================================================
// MENU LATERAL DEL PORTAL
// =====================================================
// Un solo menu para todas las paginas. Para agregar un modulo,
// basta con sumarlo a MODULOS. Cada pagina incluye:
//
//   <aside class="menu-portal" id="menuPortal" data-activo="avisos"></aside>
//   <script src="../../Scripts/comun/menu.js"></script>
//
// Lo que la pagina ponga dentro del <aside> (por ejemplo, los filtros
// de Control Ordenes) se conserva debajo del menu.

(() => {
  'use strict';

  // Rutas calculadas desde este archivo: funcionan en cualquier pagina
  const RAIZ = new URL('../../', document.currentScript.src);
  const url = ruta => new URL(ruta, RAIZ).href;

  const MODULOS = [
    { id: 'inicio', texto: 'Inicio', ruta: 'Routes/Login/index.html',
      icono: 'M3 11l9-8 9 8M5 10v11h14V10' },
    { id: 'avisos', texto: 'Control Avisos', ruta: 'Routes/avisos/index.html',
      icono: 'M6 9a6 6 0 0 1 12 0c0 6 2 8 2 8H4s2-2 2-8M10 21h4' },
    { id: 'ordenes', texto: 'Control Órdenes', ruta: 'Routes/ordenes/index.html',
      icono: 'M15 5a4 4 0 0 0-4 5l-7 7 3 3 7-7a4 4 0 0 0 5-5l-3 2-2-2z' },
    { id: 'plan', texto: 'Plan de Mantenimiento', ruta: 'Routes/planMantenimiento/index.html',
      icono: 'M4 5h16v16H4zM4 10h16M8 2v5M16 2v5' },
    { id: 'cumplimiento', texto: 'Cumplimiento del Plan', ruta: 'Routes/dashboardCumplimiento/cumplimiento.html',
      icono: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M8 12l3 3 5-6' },
    { id: 'dashboard', texto: 'Dashboard SAP', ruta: 'Routes/dashboardSap/index.html',
      icono: 'M2 21h20M6 21v-8M12 21V4M18 21V10' },
    { id: 'wcm', texto: 'WCM Preventivo', ruta: 'Routes/wcmPreventivo/index.html',
      icono: 'M12 3a5 5 0 1 0 0 10 5 5 0 0 0 0-10M9 12l-1 9 4-2 4 2-1-9',
      paginas: [
        { id: 'wcm-resumen', texto: 'Resumen', ruta: 'Routes/wcmPreventivo/index.html' },
        { id: 'wcm-ordenes', texto: 'Órdenes por verificar', ruta: 'Routes/wcmPreventivo/ordenes.html' },
        { id: 'wcm-carga', texto: 'Fuentes y parámetros', ruta: 'Routes/wcmPreventivo/carga.html' },
      ] },
    { id: 'pendientes', texto: 'Pendientes', ruta: 'Routes/pendientes/index.html',
      icono: 'M9 4h6v3H9zM9 5H5v16h14V5h-4M9 12h6M9 16h6' },
  ];

  const menu = document.getElementById('menuPortal');
  const activo = menu.dataset.activo;

  const enlace = (item, clase, contenido, actual) =>
    `<a class="${clase}${actual ? ' activo' : ''}" href="${url(item.ruta)}"` +
    `${item.id === activo ? ' aria-current="page"' : ''}>${contenido}${item.texto}</a>`;

  const modulo = m => {
    const paginas = m.paginas || [];
    const dentro = m.id === activo || paginas.some(p => p.id === activo);
    const icono = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${m.icono}"/></svg>`;

    // Las paginas internas solo se muestran dentro de su modulo
    return enlace(m, 'menu-portal-enlace', icono, dentro) +
      (dentro ? paginas.map(p => enlace(p, 'menu-portal-sub', '', p.id === activo)).join('') : '');
  };

  menu.setAttribute('aria-label', 'Navegación principal');
  menu.insertAdjacentHTML('afterbegin', `
    <a class="menu-portal-logo" href="${url(MODULOS[0].ruta)}">
      <img src="${url('assets/portada/tesalia-cbc-logo.png')}" alt="Tesalia CBC, ir al inicio">
    </a>
    <div class="menu-portal-titulo">
      <strong>PORTAL DE<br>MANTENIMIENTO</strong>
      <span>SAP · Ingeniería</span>
    </div>
    <nav class="menu-portal-nav" aria-label="Módulos del portal">${MODULOS.map(modulo).join('')}</nav>
  `);

  // En pantallas pequeñas el menu es una fila: deja a la vista la pagina actual
  const nav = menu.querySelector('.menu-portal-nav');
  const actual = nav.querySelector('[aria-current]');
  if (actual) nav.scrollLeft = actual.offsetLeft - nav.offsetLeft - 16;
})();
