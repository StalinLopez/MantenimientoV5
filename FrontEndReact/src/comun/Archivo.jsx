import { useEffect, useState } from 'react';
import { descargarArchivo } from './api.js';

// Abre una foto o un PDF guardado en la base de datos
export function EnlaceArchivo({ ruta, className = 'text-azul underline', alFallar, children }) {
  async function abrir() {
    // La pestaña se abre antes de descargar: después, el navegador la bloquearía
    const pestana = window.open('', '_blank');
    try {
      const url = await descargarArchivo(ruta);
      if (pestana) pestana.location = url; else location.assign(url);
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (error) {
      pestana?.close();
      alFallar(error.message);
    }
  }
  return <button type="button" className={className} onClick={abrir}>{children}</button>;
}

export function Foto({ ruta, alt, className }) {
  const [url, setUrl] = useState('');
  const [fallo, setFallo] = useState(false);

  useEffect(() => {
    let vigente = true;
    let propia = '';
    descargarArchivo(ruta).then(u => {
      if (!vigente) return URL.revokeObjectURL(u);
      propia = u;
      setUrl(u);
    }).catch(error => { console.error(error); if (vigente) setFallo(true); });
    return () => { vigente = false; URL.revokeObjectURL(propia); };
  }, [ruta]);

  if (!url) return <span className="text-xs text-suave">{fallo ? 'No se pudo cargar la foto' : 'Cargando…'}</span>;
  return <img src={url} alt={alt} className={className} />;
}
