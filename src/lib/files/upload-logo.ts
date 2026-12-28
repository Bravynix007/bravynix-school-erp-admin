import { shrinkImage } from './shrink-image';
import { uploadFile, type UploadTarget } from './upload-file';

/** The longer side a logo is shrunk to before it is sent: it is only ever shown small. */
export const LOGO_MAX_SIDE = 512;

/** Sends a logo picture (FIL-01 and FIL-02) and answers with the file's ID, which the record is then given. */
export async function uploadLogo(target: UploadTarget, file: File): Promise<string> {
  return (await uploadFile(target, await shrinkImage(file, LOGO_MAX_SIDE))).id;
}
