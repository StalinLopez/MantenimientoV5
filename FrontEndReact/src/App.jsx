import { createBrowserRouter, Navigate, RouterProvider } from 'react-router-dom';
import Marco, { ErrorPagina } from './comun/Marco.jsx';
import Sesion from './sesion/Sesion.jsx';

// Cada módulo se descarga solo cuando se abre
const pagina = importar => async () => ({ Component: (await importar()).default });

const rutas = createBrowserRouter([{
  Component: Marco,
  ErrorBoundary: ErrorPagina,
  HydrateFallback: () => null,
  children: [{
    ErrorBoundary: ErrorPagina,
    children: [
      { index: true, lazy: pagina(() => import('./paginas/inicio/Inicio.jsx')) },
      { path: 'avisos', lazy: pagina(() => import('./paginas/avisos/Avisos.jsx')) },
      { path: 'ordenes', lazy: pagina(() => import('./paginas/ordenes/Ordenes.jsx')) },
      { path: 'wcm', lazy: pagina(() => import('./paginas/wcm/Resumen.jsx')) },
      { path: 'wcm/ordenes', lazy: pagina(() => import('./paginas/wcm/OrdenesWcm.jsx')) },
      { path: 'wcm/ordenes/:numero', lazy: pagina(() => import('./paginas/wcm/OrdenWcm.jsx')) },
      { path: 'wcm/parametros', lazy: pagina(() => import('./paginas/wcm/Parametros.jsx')) },
      { path: 'metrologia', lazy: pagina(() => import('./paginas/metrologia/Metrologia.jsx')) },
      { path: 'pendientes', lazy: pagina(() => import('./paginas/pendientes/Pendientes.jsx')) },
      { path: '*', element: <Navigate to="/" replace /> }
    ]
  }]
}]);

export default function App() {
  return <Sesion><RouterProvider router={rutas} /></Sesion>;
}
