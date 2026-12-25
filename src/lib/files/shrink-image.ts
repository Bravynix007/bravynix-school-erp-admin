import { IMAGE_TYPES } from './upload-file';

/** The size a picture is drawn at so that its longer side is at most `maxSide`, keeping its shape. */
export function fittedSize(
  width: number,
  height: number,
  maxSide: number,
): { width: number; height: number } {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/**
 * A copy of the picture no larger than `maxSide` on its longer side, so a logo photographed at 4000 pixels does not
 * fill the store (10 GB a month, owner note) or a phone's memory. A PNG or WebP stays PNG, keeping a transparent
 * background; a JPEG stays JPEG. The picture as it was when it is already small enough, when the copy is not a
 * smaller file (a WebP copied as PNG can be ten times the size), when the browser cannot draw it (no canvas), when
 * it cannot be read, or when it is not a type the API takes, so the server refuses it with its own reason (FIL-01)
 * instead of taking a converted copy.
 */
export async function shrinkImage(file: File, maxSide: number): Promise<File> {
  if (typeof createImageBitmap !== 'function') return file;
  if (!(IMAGE_TYPES as readonly string[]).includes(file.type)) return file;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return file;
  }
  try {
    if (Math.max(bitmap.width, bitmap.height) <= maxSide) return file;
    const size = fittedSize(bitmap.width, bitmap.height, maxSide);
    const canvas = document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext('2d');
    if (!context) return file;
    context.drawImage(bitmap, 0, 0, size.width, size.height);
    const type = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.9));
    if (!blob || blob.size >= file.size) return file;
    const name = file.name.replace(/\.[^.]+$/, '') + (type === 'image/jpeg' ? '.jpg' : '.png');
    return new File([blob], name, { type });
  } finally {
    bitmap.close();
  }
}
