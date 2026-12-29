import { describe, expect, it, vi } from 'vitest';
import { uploadLogo } from './upload-logo';

const shrink = vi.hoisted(() => vi.fn());
vi.mock('./shrink-image', () => ({ shrinkImage: shrink }));
const upload = vi.hoisted(() => vi.fn());
vi.mock('./upload-file', () => ({ uploadFile: upload }));

describe('uploadLogo', () => {
  it('sends the picture shrunk to logo size, and answers with its ID', async () => {
    const picture = new File(['a big picture'], 'logo.png', { type: 'image/png' });
    const small = new File(['small'], 'logo.png', { type: 'image/png' });
    shrink.mockResolvedValue(small);
    upload.mockResolvedValue({ id: 'f9', url: null });

    expect(await uploadLogo({ purpose: 2, institutionId: 'i1' }, picture)).toBe('f9');
    expect(shrink).toHaveBeenCalledWith(picture, 512);
    expect(upload).toHaveBeenCalledWith({ purpose: 2, institutionId: 'i1' }, small);
  });
});
