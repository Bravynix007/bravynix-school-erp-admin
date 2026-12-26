import { IMAGE_TYPES } from './upload-file';

/** Which side of a picture the limit is for. */
export type LimitedSide = 'longer' | 'shorter';

/** The size a picture is drawn at so that the named side is at most `maxSide`, keeping its shape. */
export function fittedSize(
  width: number,
  height: number,
  maxSide: number,
  limited: LimitedSide = 'longer',
): { width: number; height: number } {
  const side = limited === 'longer' ? Math.max(width, height) : Math.min(width, height);
  const scale = Math.min(1, maxSide / side);
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/**
 * A copy of the picture no larger than `maxSide` on the named side, so a logo photographed at 4000 pixels does not
 * fill the store (10 GB a month, owner note) or a phone's memory. A picture that is read rather than looked at limits
 * its shorter side, so a long scrolling screenshot keeps the width its text needs. A PNG or WebP stays PNG, keeping a transparent
 * background; a JPEG stays JPEG. The picture as it was when it is already small enough, when the copy is not a
 * smaller file (a WebP copied as PNG can be ten times the size), when the browser cannot draw it (no canvas), when
 * it cannot be read, or when it is not a type the API takes, so the server refuses it with its own reason (FIL-01)
 * instead of taking a converted copy.
 */
export async function shrinkImage(
  file: File,
  maxSide: number,
  limited: LimitedSide = 'longer',
): Promise<File> {
  if (typeof createImageBitmap !== 'function') return file;
  if (!(IMAGE_TYPES as readonly string[]).includes(file.type)) return file;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return file;
  }
  try {
    const size = fittedSize(bitmap.width, bitmap.height, maxSide, limited);
    if (size.width === bitmap.width && size.height === bitmap.height) return file;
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
