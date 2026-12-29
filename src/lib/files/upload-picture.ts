import { shrinkImage } from './shrink-image';
import { MAX_FILE_BYTES, uploadFile, type UploadTarget } from './upload-file';

/** The longer side a logo is shrunk to before it is sent: it is only ever shown small. */
export const LOGO_MAX_SIDE = 512;

/** And a person's photo, as the phone app takes it. */
export const PHOTO_MAX_SIDE = 1600;

/** The most one side of a document's picture is stored at: every figure on a screenshot or a slip stays readable. */
export const DOCUMENT_MAX_SIDE = 2560;

/** Sends a picture (FIL-01 and FIL-02) and answers with the file's ID, which the record is then given. */
async function uploadPicture(target: UploadTarget, file: File, maxSide: number): Promise<string> {
  return (await uploadFile(target, await shrinkImage(file, maxSide))).id;
}

export const uploadLogo = (target: UploadTarget, file: File) => uploadPicture(target, file, LOGO_MAX_SIDE);

export const uploadPhoto = (target: UploadTarget, file: File) => uploadPicture(target, file, PHOTO_MAX_SIDE);

/**
 * Sends a document, a picture or a PDF, and answers with the file's ID. A picture is limited on its shorter side, so
 * that a long scrolling screenshot keeps its width; one still too large to upload, such as a wide photo over 5 MB, is
 * limited on its longer side instead. A PDF is sent as it is.
 */
export async function uploadDocument(target: UploadTarget, file: File): Promise<string> {
  const readable = await shrinkImage(file, DOCUMENT_MAX_SIDE, 'shorter');
  const fitted = readable.size <= MAX_FILE_BYTES ? readable : await shrinkImage(file, DOCUMENT_MAX_SIDE);
  return (await uploadFile(target, fitted)).id;
}
