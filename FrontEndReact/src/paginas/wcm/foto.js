const LADO_MAXIMO = 1600;                 // píxeles
const TAMANO_MAXIMO = 4 * 1024 * 1024;    // límite del backend

// Reduce las fotos del celular antes de subirlas
export async function prepararArchivo(archivo) {
  if (archivo.type === 'application/pdf') {
    if (archivo.size > TAMANO_MAXIMO) throw new Error('El PDF supera los 4 MB.');
    return archivo;
  }
  const imagen = await createImageBitmap(archivo).catch(() => {
    throw new Error('No se pudo abrir la imagen. Use una foto JPG o PNG, o un archivo PDF.');
  });
  const escala = Math.min(1, LADO_MAXIMO / Math.max(imagen.width, imagen.height));
  const lienzo = document.createElement('canvas');
  lienzo.width = Math.round(imagen.width * escala);
  lienzo.height = Math.round(imagen.height * escala);
  const pincel = lienzo.getContext('2d');
  pincel.fillStyle = '#fff';   // un PNG transparente quedaría negro en JPG
  pincel.fillRect(0, 0, lienzo.width, lienzo.height);
  pincel.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
  const jpg = await new Promise(r => lienzo.toBlob(r, 'image/jpeg', 0.82));
  return new File([jpg], archivo.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
}
