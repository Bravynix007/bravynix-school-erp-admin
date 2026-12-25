import { api, type ApiClient } from '@/lib/api/client';
import { ApiError } from '@/lib/api/api-error';

/** The largest file the API takes (PRD 11.2, API design 15.4). */
export const MAX_FILE_BYTES = 5_242_880;

/** The picture types every image purpose takes (API design 15.2). */
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

/** What a document purpose takes: a picture or a PDF. */
export const DOCUMENT_TYPES = [...IMAGE_TYPES, 'application/pdf'] as const;

/** Where a file belongs (FIL-01): a Society's own file names the Society, every other file its Institution. */
export type UploadTarget =
  { purpose: number; societyId: string } | { purpose: number; institutionId: string };

/** FIL-01's answer (API design 15.1): where to send the file, and how. */
interface UploadGrant {
  fileId: string;
  upload: {
    url: string;
    method: 'POST' | 'PUT';
    fields: Record<string, string>;
    headers: Record<string, string>;
  };
}

/** FIL-02's answer: the file, Ready, with its public address when it is a public image. */
export interface UploadedFile {
  id: string;
  url?: string;
}

/** The store refused what was sent, or the ticket ran out: the operator can only try again. */
function sendFailed(status: number): ApiError {
  return new ApiError(status, 'UPLOAD_FAILED', 'The upload did not go through.', null);
}

/**
 * Sends one file the way the API asks (API design 15.1): FIL-01 for a ticket, the file straight to the store, then
 * FIL-02, where the server checks what arrived. Files never pass through the API. Every refusal is an `ApiError`, so a
 * screen shows it with the rest of its errors: `FILE_TOO_LARGE`, `FILE_TYPE_NOT_ALLOWED`, `UPLOAD_FAILED`,
 * `UPLOAD_NOT_FOUND`, `FILE_CHECK_FAILED`, `NETWORK_ERROR` and the usual ones. An empty file (`FILE_EMPTY`) and a
 * file the browser cannot name a type for are refused here: FIL-01 would answer with field errors that no screen has
 * a field for.
 */
export async function uploadFile(
  target: UploadTarget,
  file: File,
  client: ApiClient = api,
  send: typeof fetch = (...args) => fetch(...args),
): Promise<UploadedFile> {
  if (file.size === 0) throw new ApiError(400, 'FILE_EMPTY', 'This file is empty.', null);
  if (file.type === '') {
    throw new ApiError(415, 'FILE_TYPE_NOT_ALLOWED', "This type of file can't be used here.", null);
  }
  const grant = await client.data<UploadGrant>('files/uploads', {
    method: 'POST',
    body: { ...target, contentType: file.type, sizeBytes: file.size, fileName: file.name },
  });
  const { url, method, fields, headers } = grant.upload;
  let body: BodyInit = file;
  if (method === 'POST') {
    const form = new FormData();
    for (const [name, value] of Object.entries(fields)) form.append(name, value);
    form.append('file', file);
    body = form;
  }
  let response: Response;
  try {
    response = await send(url, { method, headers: method === 'PUT' ? headers : undefined, body });
  } catch (error) {
    throw ApiError.network(error);
  }
  if (!response.ok) throw sendFailed(response.status);
  return client.data<UploadedFile>(`files/${encodeURIComponent(grant.fileId)}/confirm`, { method: 'POST' });
}
