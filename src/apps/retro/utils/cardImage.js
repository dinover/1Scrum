// Imágenes de las cards: se mandan en base64 por el socket, así que tienen que entrar
// en el tope del servidor (1 MB de base64, ver server/security.js → LIMITS.imageLength).

export const MAX_IMAGE_BASE64 = 1_000_000;
// base64 pesa 4/3 del archivo: ~730 KB de imagen como máximo
const MAX_IMAGE_BYTES = Math.floor((MAX_IMAGE_BASE64 - 100) * 3 / 4);
const MAX_INPUT_BYTES = 20 * 1024 * 1024;

const blobToBase64 = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = reject;
  reader.readAsDataURL(blob);
});

const loadImage = (blob) => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('No se pudo leer la imagen')); };
  img.src = url;
});

const toBlob = (canvas, type, quality) => new Promise((resolve) => canvas.toBlob(resolve, type, quality));

// Achica la imagen (lado mayor y calidad) hasta que entre en el tope.
async function shrink(blob) {
  const img = await loadImage(blob);
  const canvas = document.createElement('canvas');
  for (const [maxSide, quality] of [[1920, 0.85], [1600, 0.8], [1280, 0.75], [1024, 0.7], [800, 0.65]]) {
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    const out = await toBlob(canvas, 'image/webp', quality) || await toBlob(canvas, 'image/jpeg', quality);
    if (out && out.size <= MAX_IMAGE_BYTES) return out;
  }
  throw new Error('No se pudo achicar la imagen lo suficiente');
}

// blob → data URL lista para mandar, o error con un mensaje para mostrar.
export async function imageBlobToDataUrl(blob) {
  if (!blob || blob.size === 0) throw new Error('Imagen vacía');
  if (blob.size > MAX_INPUT_BYTES) throw new Error('Imagen muy grande (máx 20 MB)');

  let ready = blob;
  if (blob.size > MAX_IMAGE_BYTES) {
    // Un GIF animado perdería la animación al pasar por el canvas
    if (blob.type === 'image/gif') throw new Error('GIF muy grande (máx 700 KB)');
    ready = await shrink(blob);
  }
  const base64 = await blobToBase64(ready);
  if (base64.length > MAX_IMAGE_BASE64) throw new Error('Imagen muy grande');
  return base64;
}
