import { shrinkImage } from './shrink-image';
import { uploadFile, type UploadTarget } from './upload-file';

/** The longer side a logo is shrunk to before it is sent: it is only ever shown small. */
export const LOGO_MAX_SIDE = 512;

/** And a person's photo, as the phone app takes it. */
export const PHOTO_MAX_SIDE = 1600;

/** Sends a picture (FIL-01 and FIL-02) and answers with the file's ID, which the record is then given. */
async function uploadPicture(target: UploadTarget, file: File, maxSide: number): Promise<string> {
  return (await uploadFile(target, await shrinkImage(file, maxSide))).id;
}

export const uploadLogo = (target: UploadTarget, file: File) => uploadPicture(target, file, LOGO_MAX_SIDE);

export const uploadPhoto = (target: UploadTarget, file: File) => uploadPicture(target, file, PHOTO_MAX_SIDE);
