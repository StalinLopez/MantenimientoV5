import { useCallback, useEffect, useRef, useState } from 'react';

const CADA_MINUTO = 60000;

// Consulta al abrir la página y cada minuto mientras esté a la vista.
// Si una consulta falla, se conservan los datos anteriores.
export function useRefresco(consultar) {
  const [estado, setEstado] = useState({ datos: null, error: '', cargando: true });
  const funcion = useRef(consultar);
  const ocupado = useRef(false);

  const actualizar = useCallback(async () => {
    if (ocupado.current) return;
    ocupado.current = true;
    setEstado(e => ({ ...e, cargando: true }));
    try {
      const datos = await funcion.current();
      setEstado({ datos, error: '', cargando: false });
    } catch (error) {
      console.error(error);
      setEstado(e => ({ ...e, error: error.message, cargando: false }));
    } finally {
      ocupado.current = false;
    }
  }, []);

  useEffect(() => {
    actualizar();
    const reloj = setInterval(() => { if (!document.hidden) actualizar(); }, CADA_MINUTO);
    return () => clearInterval(reloj);
  }, [actualizar]);

  return { ...estado, actualizar };
}
