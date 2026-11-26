/**
 * Decodes a user-chosen file into an ImageBitmap in the browser. HEIC/HEIF is converted to JPEG
 * first; heic2any is loaded only when needed because it is large.
 */
export function isHeic(file: File): boolean {
  return /\.(heic|heif)$/i.test(file.name) || /heic|heif/i.test(file.type);
}

export async function loadImage(file: File): Promise<ImageBitmap> {
  let blob: Blob = file;
  if (isHeic(file)) {
    const { default: heic2any } = await import('heic2any');
    const out = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.92 });
    blob = Array.isArray(out) ? out[0] : out;
  }
  return createImageBitmap(blob, { imageOrientation: 'from-image' });
}

export const ACCEPTED_IMAGE = /^image\/(jpeg|png|heic|heif)$/i;

export function isAcceptedImage(file: File): boolean {
  return isHeic(file) || ACCEPTED_IMAGE.test(file.type);
}
