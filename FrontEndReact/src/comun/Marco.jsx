import { useEffect, useRef } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigation, useRouteError } from 'react-router-dom';
import { UserButton } from '@clerk/react';
import logo from '../assets/tesalia-cbc-logo.png';
import { usePersona } from '../sesion/persona.js';
import { MODULOS } from './modulos.js';
import { Boton, Mensaje } from './ui.jsx';

const INICIO = { ruta: '/', texto: 'Inicio', icono: 'M3 11l9-8 9 8M5 10v11h14V10' };

const ENLACE = 'flex flex-none items-center gap-3 rounded-lg px-3.5 py-3 text-[13px] font-semibold whitespace-nowrap hover:bg-white/10 focus-visible:outline-[#91d4ff]';

function Modulo({ modulo, ubicacion }) {
  const dentro = modulo.ruta === '/' ? ubicacion === '/' : ubicacion.startsWith(modulo.ruta);
  return <>
    <Link to={modulo.ruta} aria-current={dentro && !modulo.paginas ? 'page' : undefined}
      className={`${ENLACE} ${dentro ? 'bg-azul hover:bg-azul' : ''}`}>
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-[18px] flex-none fill-none stroke-current stroke-2" strokeLinecap="round" strokeLinejoin="round"><path d={modulo.icono} /></svg>
      {modulo.texto}
    </Link>
    {/* Las páginas internas solo se muestran dentro de su módulo */}
    {dentro && modulo.paginas?.map(p => (
      <NavLink key={p.ruta} to={p.ruta} end={p.ruta === modulo.ruta}
        className={({ isActive }) => `flex-none rounded-lg px-3.5 py-2 text-[13px] whitespace-nowrap hover:bg-white/10 lg:ml-7 ${isActive ? 'bg-white/15 font-semibold' : ''}`}>
        {p.texto}
      </NavLink>
    ))}
  </>;
}

function Menu() {
  const { pathname } = useLocation();
  const persona = usePersona();
  const nav = useRef(null);

  // En pantallas pequeñas el menú es una fila: deja a la vista la página actual
  useEffect(() => {
    const actual = nav.current.querySelector('[aria-current]');
    if (actual) nav.current.scrollLeft = actual.offsetLeft - nav.current.offsetLeft - 16;
  }, [pathname]);

  return (
    <aside aria-label="Navegación principal"
      className="flex flex-col bg-linear-170 from-marino via-marino-medio to-[#03182f] p-3 text-[#e3effb] lg:fixed lg:inset-y-0 lg:left-0 lg:w-61 lg:overflow-y-auto lg:py-6 print:hidden">
      <div className="flex items-center justify-between gap-3 lg:block">
        <Link to="/" className="block w-42 rounded-xl bg-white px-3 py-2 lg:mx-2 lg:w-auto">
          <img src={logo} alt="Tesalia CBC, ir al inicio" className="h-9 w-full object-contain lg:h-12" />
        </Link>
        <div className="lg:hidden"><UserButton /></div>
      </div>
      <div className="mt-6 hidden border-b border-white/15 px-3.5 pb-5 lg:block">
        <strong className="block text-[17px] leading-snug text-white">PORTAL DE<br />MANTENIMIENTO</strong>
        <span className="mt-2 block text-xs text-[#b4c9df]">SAP · Ingeniería</span>
      </div>
      <nav ref={nav} aria-label="Módulos del portal" className="relative mt-3 flex gap-1.5 overflow-x-auto pb-1 lg:my-5 lg:flex-col lg:overflow-visible">
        {[INICIO, ...MODULOS].map(m => <Modulo key={m.ruta} modulo={m} ubicacion={pathname} />)}
      </nav>
      <div className="mt-auto hidden items-center gap-3 rounded-lg bg-white/10 p-3 lg:flex">
        <UserButton />
        <div className="min-w-0">
          <strong className="block truncate text-[13px] text-white">{persona.nombre || 'Usuario'}</strong>
          <span className="block truncate text-xs text-[#b4c9df]" title={persona.correo}>{persona.correo}</span>
        </div>
      </div>
    </aside>
  );
}

export default function Marco() {
  const cambiando = useNavigation().state !== 'idle';
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);

  return <>
    <Menu />
    <main className={`min-w-0 lg:pl-61 print:pl-0 ${cambiando ? 'opacity-60' : ''}`}><Outlet /></main>
  </>;
}

export function ErrorPagina() {
  const error = useRouteError();
  console.error(error);
  return (
    <div className="mx-auto max-w-xl p-8">
      <Mensaje tipo="error">No se pudo abrir esta página. Vuelva a cargarla; si acaba de publicarse una versión nueva, con eso basta.</Mensaje>
      <Boton onClick={() => location.reload()}>Volver a cargar</Boton>
    </div>
  );
}
