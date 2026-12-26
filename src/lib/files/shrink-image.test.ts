import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fittedSize, shrinkImage } from './shrink-image';

describe('fittedSize', () => {
  it('scales the longer side down to the limit, keeping the shape', () => {
    expect(fittedSize(4000, 3000, 512)).toEqual({ width: 512, height: 384 });
    expect(fittedSize(1000, 4000, 512)).toEqual({ width: 128, height: 512 });
  });

  it('can limit the shorter side instead, so a long screenshot keeps its width', () => {
    expect(fittedSize(1080, 9000, 2560, 'shorter')).toEqual({ width: 1080, height: 9000 });
    expect(fittedSize(4000, 3000, 1500, 'shorter')).toEqual({ width: 2000, height: 1500 });
    expect(fittedSize(3000, 12_000, 1500, 'shorter')).toEqual({ width: 1500, height: 6000 });
  });

  it('never enlarges a small picture, and never draws a side of zero', () => {
    expect(fittedSize(300, 200, 512)).toEqual({ width: 300, height: 200 });
    expect(fittedSize(10_000, 1, 512)).toEqual({ width: 512, height: 1 });
  });
});

describe('shrinkImage', () => {
  const close = vi.fn();
  let bitmap: { width: number; height: number; close: () => void };
  const drawImage = vi.fn();
  let blob: Blob | null;

  beforeEach(() => {
    close.mockReset();
    drawImage.mockReset();
    bitmap = { width: 2048, height: 1024, close };
    blob = new Blob(['small'], { type: 'image/png' });
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => bitmap),
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage,
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
      this: HTMLCanvasElement,
      done,
      type,
    ) {
      done(blob === null ? null : new Blob(['small'], { type }));
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('draws a large PNG at the limit and keeps it a PNG, so a transparent background survives', async () => {
    const file = new File(['a big picture'], 'crest.webp', { type: 'image/webp' });
    const small = await shrinkImage(file, 512);
    expect(drawImage).toHaveBeenCalledWith(bitmap, 0, 0, 512, 256);
    expect(small.type).toBe('image/png');
    expect(small.name).toBe('crest.png');
    expect(close).toHaveBeenCalled();
  });

  it('keeps a JPEG a JPEG', async () => {
    const small = await shrinkImage(new File(['a big picture'], 'photo.jpeg', { type: 'image/jpeg' }), 512);
    expect(small.type).toBe('image/jpeg');
    expect(small.name).toBe('photo.jpg');
  });

  it('keeps the picture as it was when the copy is not a smaller file', async () => {
    const file = new File(['tiny!'], 'scan.webp', { type: 'image/webp' });
    expect(await shrinkImage(file, 512)).toBe(file);
    expect(drawImage).toHaveBeenCalled();
    expect(close).toHaveBeenCalled();
  });

  it('keeps a long screenshot whole when only its shorter side is limited', async () => {
    bitmap = { width: 1080, height: 9000, close };
    const file = new File(['a long screenshot'], 'proof.png', { type: 'image/png' });
    expect(await shrinkImage(file, 2560, 'shorter')).toBe(file);
    expect(drawImage).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalled();
  });

  it('returns a picture that is already small enough as it was', async () => {
    bitmap = { width: 512, height: 300, close };
    const file = new File(['ok'], 'logo.png', { type: 'image/png' });
    expect(await shrinkImage(file, 512)).toBe(file);
    expect(drawImage).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalled();
  });

  it('leaves a type the API does not take alone, so the server refuses it with its reason', async () => {
    const file = new File(['gif'], 'logo.gif', { type: 'image/gif' });
    expect(await shrinkImage(file, 512)).toBe(file);
    expect(createImageBitmap).not.toHaveBeenCalled();
  });

  it('returns the picture as it was when it cannot be read or drawn', async () => {
    const file = new File(['bad'], 'logo.png', { type: 'image/png' });
    vi.mocked(createImageBitmap).mockRejectedValueOnce(new Error('broken'));
    expect(await shrinkImage(file, 512)).toBe(file);

    blob = null;
    expect(await shrinkImage(file, 512)).toBe(file);
  });

  it('returns the picture as it was where the browser has no createImageBitmap', async () => {
    vi.stubGlobal('createImageBitmap', undefined);
    const file = new File(['x'], 'logo.png', { type: 'image/png' });
    expect(await shrinkImage(file, 512)).toBe(file);
  });
});
