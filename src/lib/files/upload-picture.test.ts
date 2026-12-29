import { describe, expect, it, vi } from 'vitest';
import { uploadLogo, uploadPhoto } from './upload-picture';

const shrink = vi.hoisted(() => vi.fn());
vi.mock('./shrink-image', () => ({ shrinkImage: shrink }));
const upload = vi.hoisted(() => vi.fn());
vi.mock('./upload-file', () => ({ uploadFile: upload }));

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
