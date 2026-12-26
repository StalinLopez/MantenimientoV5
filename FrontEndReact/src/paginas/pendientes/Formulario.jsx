import { useState } from 'react';
import { enviar } from '../../comun/api.js';
import { Boton, Campo, Entrada, Lista, Mensaje, Ventana } from '../../comun/ui.jsx';

export const PRIORIDADES = ['BAJA', 'MEDIA', 'ALTA', 'CRITICA'];
export const ESTADOS = ['PENDIENTE', 'EN PROCESO', 'COMPLETADO', 'CANCELADO'];

const NUEVO = { area_trabajo: '', solicitante: '', descripcion: '', costo: '', prioridad: 'MEDIA', estado: 'PENDIENTE' };

// Sirve para crear (sin pendiente) y para modificar
export default function Formulario({ pendiente, alCerrar, alGuardar }) {
  const [datos, setDatos] = useState(() => pendiente ? { ...pendiente, costo: pendiente.costo ?? '' } : NUEVO);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const campo = nombre => ({ value: datos[nombre], onChange: e => setDatos({ ...datos, [nombre]: e.target.value }) });

  async function guardar(e) {
    e.preventDefault();
    setGuardando(true);
    setError('');
    try {
      await enviar(pendiente ? `/api/pendientes/${pendiente.id}` : '/api/pendientes', pendiente ? 'PUT' : 'POST', {
        area_trabajo: datos.area_trabajo.trim(),
        solicitante: datos.solicitante.trim(),
        descripcion: datos.descripcion.trim(),
        costo: datos.costo === '' ? null : Number(datos.costo),
        prioridad: datos.prioridad,
        estado: datos.estado
      });
      alGuardar(pendiente ? `Se actualizó el pendiente #${pendiente.id}.` : 'Se guardó el pendiente.');
    } catch (e) {
      setError(e.message);
      setGuardando(false);
    }
  }

  return (
    <Ventana titulo={pendiente ? `Modificar pendiente #${pendiente.id}` : 'Nuevo pendiente'} ancho="max-w-lg" alCerrar={alCerrar}>
      <form onSubmit={guardar} className="grid grid-cols-2 gap-3">
        <Campo etiqueta="Área">{id => <Entrada id={id} required maxLength={80} {...campo('area_trabajo')} />}</Campo>
        <Campo etiqueta="Solicitante">{id => <Entrada id={id} required maxLength={80} {...campo('solicitante')} />}</Campo>
        <Campo etiqueta="Descripción" className="col-span-2">{id => <Entrada id={id} required maxLength={250} {...campo('descripcion')} />}</Campo>
        <Campo etiqueta="Costo aproximado" className="col-span-2">{id => <Entrada id={id} type="number" min="0" step="0.01" {...campo('costo')} />}</Campo>
        <Campo etiqueta="Prioridad">{id => <Lista id={id} opciones={PRIORIDADES} {...campo('prioridad')} />}</Campo>
        <Campo etiqueta="Estado">{id => <Lista id={id} opciones={ESTADOS} {...campo('estado')} />}</Campo>
        <div className="col-span-2 mt-2">
          <Mensaje tipo="error">{error}</Mensaje>
          <div className="flex justify-end gap-2">
            <Boton variante="linea" onClick={alCerrar}>Cancelar</Boton>
            <Boton type="submit" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</Boton>
          </div>
        </div>
      </form>
    </Ventana>
  );
}
