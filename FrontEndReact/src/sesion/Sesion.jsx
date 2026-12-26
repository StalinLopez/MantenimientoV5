import { useEffect, useState } from 'react';
import { ClerkFailed, ClerkProvider, SignIn, useAuth } from '@clerk/react';
import { esES } from '@clerk/localizations';
import logo from '../assets/tesalia-cbc-logo.png';
import planta from '../assets/planta-machachi.jpg';
import { borrarCache, pedir, usarToken } from '../comun/api.js';
import { Boton, Mensaje } from '../comun/ui.jsx';
import { Persona } from './persona.js';

const CLAVE = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;

function Portada({ children }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden bg-cover bg-center lg:block" style={{ backgroundImage: `url(${planta})` }}>
        <div className="absolute inset-0 bg-linear-to-t from-marino via-marino/70 to-marino/20" />
        <div className="absolute inset-x-0 bottom-0 p-12 text-white">
          <h1 className="text-4xl font-extrabold tracking-tight">Portal de Mantenimiento 4.0</h1>
          <p className="mt-3 max-w-md text-[#c6e0f7]">Planificación, ejecución y análisis de mantenimiento de la planta Machachi.</p>
        </div>
      </div>
      <div className="flex flex-col items-center justify-center gap-8 bg-white p-6">
        <img src={logo} alt="Tesalia CBC" className="h-16 max-w-64 object-contain" />
        {children}
      </div>
    </div>
  );
}

function Ingreso() {
  // Al salir no quedan datos de SAP guardados en el navegador
  useEffect(() => { borrarCache(); sessionStorage.clear(); }, []);
  return <Portada><SignIn routing="hash" withSignUp /></Portada>;
}

// Guarda a la persona en la base de datos antes de abrir el portal
function Registro({ sesion, salir, children }) {
  const clave = `ingreso-${sesion}`;
  const [persona, setPersona] = useState(() => JSON.parse(sessionStorage.getItem(clave)));
  const [error, setError] = useState('');
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    if (persona) return;
    let vigente = true;
    pedir('/api/usuarios/ingreso', { method: 'POST' }).then(({ data }) => {
      if (!vigente) return;
      sessionStorage.setItem(clave, JSON.stringify(data));
      setPersona(data);
    }).catch(e => { if (vigente) setError(e.message); });
    return () => { vigente = false; };
  }, [persona, clave, intento]);

  if (persona) return <Persona value={persona}>{children}</Persona>;

  return (
    <Portada>
      {error ? (
        <div className="w-full max-w-md">
          <Mensaje tipo="error">{error}</Mensaje>
          <div className="flex gap-3">
            <Boton onClick={() => { setError(''); setIntento(n => n + 1); }}>Intentar otra vez</Boton>
            <Boton variante="linea" onClick={salir}>Cerrar sesión</Boton>
          </div>
        </div>
      ) : <p role="status" className="text-suave">Registrando su ingreso…</p>}
    </Portada>
  );
}

function Puerta({ children }) {
  const { isLoaded, isSignedIn, sessionId, getToken, signOut } = useAuth();
  usarToken(getToken);

  if (!isLoaded) return (
    <Portada>
      <p role="status" className="text-suave">Abriendo el portal…</p>
      <ClerkFailed><Mensaje tipo="error">No se pudo conectar con el inicio de sesión. Revise su red y vuelva a cargar la página.</Mensaje></ClerkFailed>
    </Portada>
  );
  if (!isSignedIn) return <Ingreso />;
  return <Registro key={sessionId} sesion={sessionId} salir={() => signOut()}>{children}</Registro>;
}

export default function Sesion({ children }) {
  if (!CLAVE) return (
    <Portada><Mensaje tipo="aviso">Falta la clave de Clerk. Escriba VITE_CLERK_PUBLISHABLE_KEY en el archivo .env o en las variables de Vercel y vuelva a iniciar la aplicación.</Mensaje></Portada>
  );
  return (
    <ClerkProvider publishableKey={CLAVE} localization={esES} afterSignOutUrl="/">
      <Puerta>{children}</Puerta>
    </ClerkProvider>
  );
}
