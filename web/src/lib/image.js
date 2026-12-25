import { ApiError } from '../api.js';

/** Shrinks a photo on the phone before upload: max 1280px, JPEG. Keeps uploads fast on slow networks and the database small. */
export async function resizeImage(file, maxSide = 1280, quality = 0.8) {
  if (!file || !file.type.startsWith('image/')) throw new ApiError('BAD_IMAGE', 'Not an image');
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    bitmap = await new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new ApiError('BAD_IMAGE', 'Unreadable image')); };
      img.src = url;
    });
  }
  const w = bitmap.width; const h = bitmap.height;
  const scale = Math.min(1, maxSide / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * scale)); canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
  canvas.width = 0; canvas.height = 0; // release memory on low-end phones
  if (!blob) throw new ApiError('BAD_IMAGE', 'Could not process image');
  return blob;
}
