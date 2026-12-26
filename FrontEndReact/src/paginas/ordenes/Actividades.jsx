import { useEffect, useState } from 'react';
import { pedir } from '../../comun/api.js';
import { numero } from '../../comun/formato.js';
import { Celda, Mensaje, Tabla, Ventana } from '../../comun/ui.jsx';

const cantidad = v => v.toLocaleString('es-EC');

function aviso({ data, resumen }) {
  if (!data.length) return 'Esta orden no tiene actividades cargadas de IW49N.';
  if (resumen.sinConvertir) return 'El total no incluye las actividades cuya unidad no se puede pasar a horas.';
  if (!resumen.horas) return 'Las actividades de esta orden no tienen duración definida en SAP.';
  return '';
}

export default function Actividades({ orden, alCerrar }) {
  const [respuesta, setRespuesta] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let vigente = true;
    pedir('/api/iw49n/consultar?' + new URLSearchParams({ orden: orden.orden }))
      .then(r => { if (vigente) setRespuesta(r); })
      .catch(e => { if (vigente) setError(e.message); });
    return () => { vigente = false; };
  }, [orden.orden]);

  return (
    <Ventana titulo={`Orden ${orden.orden} · ${orden.descripcion}`} ancho="max-w-4xl" alCerrar={alCerrar}>
      <Mensaje tipo="error">{error && `No se pudieron consultar las actividades: ${error}`}</Mensaje>
      <Mensaje tipo="cargando">{!respuesta && !error && 'Consultando actividades…'}</Mensaje>
      <Mensaje tipo="aviso">{respuesta && aviso(respuesta)}</Mensaje>
      {respuesta?.data.length > 0 && (
        <Tabla columnas={[{ titulo: 'Operación' }, { titulo: 'Actividad' }, { titulo: 'Puesto de trabajo' }, { titulo: 'Duración normal', num: true }]}
          pie={<tr className="font-semibold"><Celda colSpan={3}>Total planificado</Celda><Celda num>{cantidad(respuesta.resumen.horas)} h</Celda></tr>}>
          {respuesta.data.map((a, i) => (
            <tr key={i}>
              <Celda>{a.operacion || '—'}</Celda>
              <Celda>{a.descripcion || '—'}</Celda>
              <Celda>{a.puesto || '—'}</Celda>
              <Celda num>{a.horas != null ? `${cantidad(a.horas)} h` : a.duracion == null ? numero(null) : `${cantidad(a.duracion)} ${a.unidad || '(sin unidad)'}`}</Celda>
            </tr>
          ))}
        </Tabla>
      )}
    </Ventana>
  );
}
