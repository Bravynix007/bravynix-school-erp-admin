import { describe, expect, it, vi } from 'vitest';
import { ApiClient } from '@/lib/api/client';
import { ApiError } from '@/lib/api/api-error';
import { fail, fakeFetch, ok } from '@/test/fake-api';
import { uploadFile } from './upload-file';

const picture = new File(['png-bytes'], 'logo.png', { type: 'image/png' });
const grant = (method: 'PUT' | 'POST') =>
  ok({
    fileId: 'f1',
    upload: {
      url: 'https://store.test/bucket',
      method,
      fields: method === 'POST' ? { key: 'public/s1/_society/1/f1', policy: 'p' } : {},
      headers: method === 'PUT' ? { 'Content-Type': 'image/png' } : {},
    },
  });

function setUp(...replies: Parameters<typeof fakeFetch>) {
  const apiFetch = fakeFetch(...replies);
  return { apiFetch, client: new ApiClient({ baseUrl: 'http://api.test/v1', fetch: apiFetch }) };
}

const stored = (status = 200) => vi.fn(async () => new Response(null, { status }));

describe('uploadFile', () => {
  it.each([
    ['an empty file', new File([], 'blank.png', { type: 'image/png' }), 'FILE_EMPTY'],
    ['a file with no type', new File(['bytes'], 'mystery'), 'FILE_TYPE_NOT_ALLOWED'],
  ])('refuses %s before asking for a ticket', async (_name, file, code) => {
    const { apiFetch, client } = setUp();
    const send = stored();
    await expect(uploadFile({ purpose: 1, societyId: 's1' }, file, client, send)).rejects.toMatchObject({
      code,
    });
    expect(apiFetch).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it('asks FIL-01 for a ticket, puts the file in the store, then confirms it with FIL-02', async () => {
    const { apiFetch, client } = setUp(grant('PUT'), ok({ id: 'f1', url: 'https://cdn.test/f1' }));
    const send = stored();
    const file = await uploadFile({ purpose: 1, societyId: 's1' }, picture, client, send);

    expect(file).toEqual({ id: 'f1', url: 'https://cdn.test/f1' });
    const [ticketUrl, ticket] = apiFetch.mock.calls[0]!;
    expect(String(ticketUrl)).toBe('http://api.test/v1/files/uploads');
    expect(JSON.parse(String(ticket?.body))).toEqual({
      purpose: 1,
      societyId: 's1',
      contentType: 'image/png',
      sizeBytes: picture.size,
      fileName: 'logo.png',
    });
    expect(send).toHaveBeenCalledWith('https://store.test/bucket', {
      method: 'PUT',
      headers: { 'Content-Type': 'image/png' },
      body: picture,
    });
    expect(String(apiFetch.mock.calls[1]![0])).toBe('http://api.test/v1/files/f1/confirm');
    expect(apiFetch.mock.calls[1]![1]?.method).toBe('POST');
  });

  it('sends a form with the policy fields first and the file last when the ticket is a POST', async () => {
    const { client } = setUp(grant('POST'), ok({ id: 'f1' }));
    const send = stored(204);
    await uploadFile({ purpose: 2, institutionId: 'i1' }, picture, client, send);

    const init = (send.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(init.method).toBe('POST');
    expect(init.headers).toBeUndefined();
    const form = init.body as FormData;
    expect([...form.keys()]).toEqual(['key', 'policy', 'file']);
    expect(form.get('file')).toBeInstanceOf(File);
  });

  it('passes on FIL-01’s refusal without sending anything to the store', async () => {
    const { client } = setUp(fail(413, 'FILE_TOO_LARGE'));
    const send = stored();
    await expect(uploadFile({ purpose: 1, societyId: 's1' }, picture, client, send)).rejects.toMatchObject({
      code: 'FILE_TOO_LARGE',
    });
    expect(send).not.toHaveBeenCalled();
  });

  it('reports a store refusal as UPLOAD_FAILED and does not confirm', async () => {
    const { apiFetch, client } = setUp(grant('PUT'));
    await expect(
      uploadFile({ purpose: 1, societyId: 's1' }, picture, client, stored(403)),
    ).rejects.toMatchObject({
      status: 403,
      code: 'UPLOAD_FAILED',
    });
    expect(apiFetch).toHaveBeenCalledTimes(1);
  });

  it('reports an unreachable store as a network error', async () => {
    const { client } = setUp(grant('PUT'));
    const send = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    const error = await uploadFile({ purpose: 1, societyId: 's1' }, picture, client, send).catch(
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe('NETWORK_ERROR');
  });

  it('passes on FIL-02’s refusal when the server finds the file is not what it claims', async () => {
    const { client } = setUp(grant('PUT'), fail(422, 'FILE_CHECK_FAILED'));
    await expect(
      uploadFile({ purpose: 1, societyId: 's1' }, picture, client, stored()),
    ).rejects.toMatchObject({
      code: 'FILE_CHECK_FAILED',
    });
  });
});
