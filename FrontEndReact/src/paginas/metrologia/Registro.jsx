import { useRef, useState } from 'react';
import { borrar, enviar, subirArchivo } from '../../comun/api.js';
import { EnlaceArchivo } from '../../comun/Archivo.jsx';
import { fechaCorta, fechaHora } from '../../comun/formato.js';
import { AreaTexto, Boton, Campo, Entrada, Lista, Mensaje, Nota, Ventana } from '../../comun/ui.jsx';
import { estadoDe, ROLES, SERVICIOS, TIPOS_CALIBRACION } from './calculos.js';

const validacionDe = o => o.certificados.length
  ? 'Indique quién revisó el certificado o la etiqueta.' : 'Primero suba el certificado o la etiqueta.';

// orden se actualiza sola al recargar; lo escrito en el formulario no se pierde
export default function Registro({ orden, sinTablas, recargar, alCerrar, alGuardar }) {
  const [datos, setDatos] = useState({
    servicio: orden.servicioManual, calibracion: orden.calibracion, patron: orden.patron, proveedor: orden.proveedor,
    enviado: orden.enviado, retornado: orden.retornado, observacion: orden.observacion,
    validadoPor: orden.validadoPor, validadoRol: orden.validadoRol
  });
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const archivo = useRef(null);
  const externa = datos.calibracion === 'EXTERNA';
  const campo = nombre => ({ value: datos[nombre], onChange: e => setDatos({ ...datos, [nombre]: e.target.value }) });

  async function hacer(accion) {
    setOcupado(true);
    setError('');
    try {
      await accion();
    } catch (e) {
      console.error(e);
      setError(e.message);
    }
    setOcupado(false);
  }

  // Al cambiar los certificados el backend quita la validación
  const cambiarCertificados = accion => hacer(async () => {
    await accion();
    setDatos(d => ({ ...d, validadoPor: '', validadoRol: '' }));
    await recargar();
  });

  const guardar = e => {
    e.preventDefault();
    hacer(async () => {
      await enviar(`/api/metrologia/ordenes/${orden.orden}`, 'PUT', { instrumento: orden.instrumento, ...datos });
      await recargar();
      alGuardar();
    });
  };

  return (
    <Ventana titulo={orden.descripcion || `Orden ${orden.orden}`} alCerrar={alCerrar}
      detalle={`Orden ${orden.orden} · ${estadoDe(orden).texto} · Planificada ${fechaCorta(orden.fechaPlan)}`}>
      <form onSubmit={guardar} className="grid gap-5">
        <fieldset>
          <legend className="font-semibold">Instrumento</legend>
          <Nota className="mb-2.5">{orden.ubicacion ? `Ubicación en SAP: ${orden.ubicacion}. ` : 'SAP no trae la descripción de la ubicación. '}Lo que elija se conserva para las próximas órdenes del mismo plan y equipo.</Nota>
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo etiqueta="Servicio">{id => <Lista id={id} {...campo('servicio')} opciones={[
              ['', orden.servicioAutomatico ? `Automático: ${SERVICIOS[orden.servicioAutomatico]}` : 'Sin asignar'], ...Object.entries(SERVICIOS)]} />}</Campo>
            <Campo etiqueta="Calibración">{id => <Lista id={id} {...campo('calibracion')} opciones={[['', 'Sin asignar'], ...Object.entries(TIPOS_CALIBRACION)]} />}</Campo>
            {externa && <Campo etiqueta="Proveedor">{id => <Entrada id={id} maxLength={120} {...campo('proveedor')} />}</Campo>}
            <label className="flex cursor-pointer items-center gap-2 self-end py-2.5">
              <input type="checkbox" className="size-4 accent-azul" checked={datos.patron} onChange={e => setDatos({ ...datos, patron: e.target.checked })} /> Es instrumento patrón
            </label>
          </div>
        </fieldset>

        {externa && (
          <fieldset>
            <legend className="mb-1.5 font-semibold">Envío al proveedor</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo etiqueta="Fecha de envío">{id => <Entrada id={id} type="date" {...campo('enviado')} />}</Campo>
              <Campo etiqueta="Fecha de retorno">{id => <Entrada id={id} type="date" {...campo('retornado')} />}</Campo>
            </div>
          </fieldset>
        )}

        <fieldset>
          <legend className="mb-1.5 font-semibold">Certificado o etiqueta</legend>
          <ul className="mb-2.5">
            {orden.certificados.map(c => (
              <li key={c.id} className="flex items-center justify-between gap-3 py-1 wrap-anywhere">
                <EnlaceArchivo ruta={`/api/metrologia/certificados/${c.id}`} alFallar={setError} className="text-left text-azul underline">{c.nombre}</EnlaceArchivo>
                <Boton variante="peligro" disabled={ocupado} aria-label={`Quitar ${c.nombre}`} onClick={() => {
                  if (confirm('¿Quitar este archivo? También se quita la validación.')) cambiarCertificados(() => borrar(`/api/metrologia/certificados/${c.id}`));
                }}>Quitar</Boton>
              </li>
            ))}
            {!orden.certificados.length && <li><Nota>Aún no hay archivos.</Nota></li>}
          </ul>
          <div className="flex items-center gap-3">
            <Boton variante="chico" disabled={ocupado || sinTablas} onClick={() => archivo.current.click()}>Subir PDF o foto</Boton>
            <Nota>Hasta 4 MB</Nota>
          </div>
          <input ref={archivo} type="file" hidden accept="image/jpeg,image/png,application/pdf" onChange={e => {
            const [elegido] = e.target.files;
            e.target.value = '';
            if (elegido) cambiarCertificados(() => subirArchivo(`/api/metrologia/ordenes/${orden.orden}/certificados`, elegido));
          }} />
        </fieldset>

        <fieldset disabled={!orden.certificados.length}>
          <legend className="font-semibold">Validación</legend>
          <Nota className="mb-2.5">{orden.validadoPor
            ? `Validado por ${orden.validadoPor} (${ROLES[orden.validadoRol]}) el ${fechaHora(orden.validadoEl)}` : validacionDe(orden)}</Nota>
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo etiqueta="Validado por">{id => <Entrada id={id} maxLength={80} {...campo('validadoPor')} />}</Campo>
            <Campo etiqueta="Área">{id => <Lista id={id} {...campo('validadoRol')} opciones={[['', 'Elija'], ...Object.entries(ROLES)]} />}</Campo>
          </div>
        </fieldset>

        <Campo etiqueta="Observación">{id => <AreaTexto id={id} maxLength={1000} {...campo('observacion')} />}</Campo>

        <div>
          <Mensaje tipo="error">{error}</Mensaje>
          <div className="flex justify-end"><Boton type="submit" disabled={ocupado || sinTablas}>{ocupado ? 'Guardando…' : 'Guardar'}</Boton></div>
        </div>
      </form>
    </Ventana>
  );
}
