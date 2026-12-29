import { describe, expect, it, vi } from 'vitest';
import type * as UploadFileModule from './upload-file';
import { uploadDocument, uploadLogo, uploadPhoto } from './upload-picture';

const shrink = vi.hoisted(() => vi.fn());
vi.mock('./shrink-image', () => ({ shrinkImage: shrink }));
const upload = vi.hoisted(() => vi.fn());
vi.mock('./upload-file', async (original) => ({
  ...(await original<typeof UploadFileModule>()),
  uploadFile: upload,
}));

describe('the picture uploads', () => {
  it('sends the picture shrunk to logo size, and answers with its ID', async () => {
    const picture = new File(['a big picture'], 'logo.png', { type: 'image/png' });
    const small = new File(['small'], 'logo.png', { type: 'image/png' });
    shrink.mockResolvedValue(small);
    upload.mockResolvedValue({ id: 'f9', url: null });

    expect(await uploadLogo({ purpose: 2, institutionId: 'i1' }, picture)).toBe('f9');
    expect(shrink).toHaveBeenCalledWith(picture, 512);
    expect(upload).toHaveBeenCalledWith({ purpose: 2, institutionId: 'i1' }, small);
  });

  it('keeps a person’s photo large enough to be looked at', async () => {
    const picture = new File(['a big picture'], 'me.jpg', { type: 'image/jpeg' });
    shrink.mockResolvedValue(picture);
    upload.mockResolvedValue({ id: 'f3' });

    expect(await uploadPhoto({ purpose: 3, institutionId: 'i1' }, picture)).toBe('f3');
    expect(shrink).toHaveBeenCalledWith(picture, 1600);
  });
});

describe('a document upload', () => {
  const target = { purpose: 6, institutionId: 'i1' };
  const big = (bytes: number) => new File([new Uint8Array(bytes)], 'slip.jpg', { type: 'image/jpeg' });

  it('limits a picture on its shorter side, so a long screenshot keeps its width', async () => {
    const fitted = big(10);
    shrink.mockReset().mockResolvedValue(fitted);
    upload.mockResolvedValue({ id: 'f1' });
    const file = big(20);
    expect(await uploadDocument(target, file)).toBe('f1');
    expect(shrink).toHaveBeenCalledExactlyOnceWith(file, 2560, 'shorter');
    expect(upload).toHaveBeenLastCalledWith(target, fitted);
  });

  it('limits one still too large to upload on its longer side instead', async () => {
    const fitted = big(10);
    shrink
      .mockReset()
      .mockResolvedValueOnce(big(5 * 1024 * 1024 + 1))
      .mockResolvedValueOnce(fitted);
    upload.mockResolvedValue({ id: 'f2' });
    const file = big(20);
    expect(await uploadDocument(target, file)).toBe('f2');
    expect(shrink).toHaveBeenLastCalledWith(file, 2560);
    expect(upload).toHaveBeenLastCalledWith(target, fitted);
  });
});
