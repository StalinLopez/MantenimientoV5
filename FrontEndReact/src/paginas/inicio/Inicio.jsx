import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import logo from '../../assets/tesalia-cbc-logo.png';
import planta from '../../assets/planta-machachi.jpg';
import { MODULOS } from '../../comun/modulos.js';

const CLAVE = 'portal_mantenimiento_4_intro_v1';
const DURACION = 5000;

const debeMostrarse = () => sessionStorage.getItem(CLAVE) !== '1'
  && !matchMedia('(prefers-reduced-motion: reduce)').matches;

// Introducción animada: aparece una vez por sesión
function Introduccion() {
  const [visible, setVisible] = useState(debeMostrarse);
  const boton = useRef(null);
  const cerrar = useCallback(() => {
    sessionStorage.setItem(CLAVE, '1');
    setVisible(false);
  }, []);

  useEffect(() => {
    if (!visible) return;
    const reloj = setTimeout(cerrar, DURACION);
    const tecla = e => { if (e.key === 'Escape') cerrar(); };
    document.addEventListener('keydown', tecla);
    document.body.style.overflow = 'hidden';
    boton.current.focus();
    return () => {
      clearTimeout(reloj);
      document.removeEventListener('keydown', tecla);
      document.body.style.overflow = '';
    };
  }, [visible, cerrar]);

  if (!visible) return null;
  return (
    <div role="dialog" aria-modal="true" aria-label="Bienvenida al Portal de Mantenimiento 4.0"
      className="fixed inset-0 z-50 grid place-items-center bg-[radial-gradient(ellipse_at_78%_20%,#13599a_0%,#092b51_38%,#031427_82%)] p-5 text-center text-white">
      <div className="w-full max-w-3xl">
        <img src={logo} alt="Tesalia CBC" className="mx-auto h-20 w-64 animate-entrar rounded-2xl bg-white object-contain px-6 py-3" />
        <p className="mt-7 animate-entrar text-xs font-extrabold tracking-[4px] text-[#8ed5ff] [animation-delay:.35s]">INGENIERÍA · MACHACHI</p>
        <h2 className="mt-2 animate-entrar text-4xl leading-tight font-black tracking-tight [animation-delay:.6s] sm:text-7xl">PORTAL DE<br /><span className="text-[#53b8ff]">MANTENIMIENTO 4.0</span></h2>
        <p className="my-6 animate-entrar text-lg text-[#c6e8ff] [animation-delay:1.1s]">Ingeniería · Tecnología · Confiabilidad</p>
        <div className="flex animate-entrar flex-wrap justify-center gap-2 [animation-delay:1.5s]">
          {['Planificación', 'Órdenes SAP', 'Avisos', 'Programación', 'Indicadores'].map(t => (
            <span key={t} className="rounded-full border border-[#76caff50] bg-white/5 px-4 py-2 text-xs font-semibold">{t}</span>
          ))}
        </div>
        <div aria-hidden="true" className="mx-auto my-8 h-[3px] max-w-lg overflow-hidden rounded bg-white/15">
          <span className="block h-full animate-llenar bg-linear-to-r from-azul to-[#75e1ff]" />
        </div>
        <button ref={boton} type="button" onClick={cerrar} className="rounded-lg border border-[#91d4ff8a] px-5 py-3 text-[13px] font-semibold hover:bg-white/15 focus-visible:outline-[#91d4ff]">Ingresar al portal →</button>
      </div>
    </div>
  );
}

function TarjetaModulo({ modulo: m }) {
  return (
    <article className="flex gap-4 rounded-2xl border border-borde bg-white p-5 transition hover:-translate-y-0.5 hover:shadow-lg">
      <div className={`grid size-13 flex-none place-items-center rounded-xl font-black ${m.sigla.length > 2 ? 'text-base' : 'text-2xl'} ${m.tinte}`}>{m.sigla}</div>
      <div className="flex min-w-0 flex-col items-start">
        <h3 className="text-base font-bold">{m.titulo}</h3>
        <p className="mt-1.5 text-[13px] text-suave">{m.descripcion}</p>
        <ul className="my-3 text-[12.5px] leading-relaxed text-[#45617d]">
          {m.puntos.map(p => <li key={p}><span aria-hidden="true" className="mr-1.5 font-black text-azul">✓</span>{p}</li>)}
        </ul>
        <Link to={m.ruta} className={`mt-auto rounded-lg px-4 py-2.5 text-[13px] font-bold text-white hover:brightness-90 ${m.color}`}>Abrir {m.texto} →</Link>
      </div>
    </article>
  );
}

export default function Inicio() {
  return <>
    <title>Portal de Mantenimiento 4.0 | Tesalia CBC</title>
    <Introduccion />
    <header className="relative flex min-h-72 items-center overflow-hidden bg-white">
      <img src={planta} alt="" className="absolute inset-y-0 right-0 h-full w-full object-cover object-[center_43%] md:w-2/3" />
      <div className="absolute inset-0 bg-linear-to-r from-white from-30% via-white/90 via-45% to-white/40 md:to-transparent" />
      <div className="relative max-w-3xl px-6 py-9 sm:px-10">
        <img src={logo} alt="Tesalia CBC" className="h-14 w-56 object-contain object-left mix-blend-multiply" />
        <p className="mt-2 mb-3 text-[11px] font-extrabold tracking-[2.4px] text-[#1c4b7a]">INGENIERÍA Y MANTENIMIENTO</p>
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-[40px] sm:leading-tight">Portal de <span className="text-azul">Mantenimiento</span> SAP</h1>
        <p className="mt-3 max-w-lg text-[15px] text-[#3b536d]">Planificación, ejecución y análisis de mantenimiento para una operación confiable y eficiente.</p>
        <p className="mt-4 text-xs font-bold text-[#174f7d]">Machachi, Ecuador · Seguridad · Personas · Confiabilidad</p>
      </div>
    </header>
    <section aria-label="Módulos disponibles" className="mx-auto max-w-[1700px] px-4 py-6 sm:px-7">
      <h2 className="text-2xl font-bold">Módulos del Portal</h2>
      <p className="mt-1 mb-4 text-suave">Acceso rápido a las principales herramientas de mantenimiento.</p>
      <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {MODULOS.map(m => <TarjetaModulo key={m.ruta} modulo={m} />)}
      </div>
    </section>
  </>;
}
