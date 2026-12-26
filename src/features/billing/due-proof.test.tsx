import { focusManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { ApiError } from '@/lib/api/api-error';
import type * as UploadFileModule from '@/lib/files/upload-file';
import { due } from '@/test/dues';
import { renderScreen } from '@/test/render';
import { DueSheet } from './due-sheet';

const api = vi.hoisted(() => ({
  get: vi.fn(),
  markPaid: vi.fn(),
  attachProof: vi.fn(),
  removeProof: vi.fn(),
  proofLinks: vi.fn(),
}));
vi.mock('./dues-api', () => ({ duesApi: api }));

const upload = vi.hoisted(() => vi.fn());
vi.mock('@/lib/files/upload-file', async (original) => ({
  ...(await original<typeof UploadFileModule>()),
  uploadFile: upload,
}));

const shrink = vi.hoisted(() => vi.fn());
vi.mock('@/lib/files/shrink-image', () => ({ shrinkImage: shrink }));

const openDownload = vi.hoisted(() => vi.fn());
vi.mock('@/lib/files/open-download', () => ({ openDownload }));

const PROOF = {
  fileId: 'f1',
  contentType: 'application/pdf',
  sizeBytes: 204800,
  attachedAt: '2026-11-02T05:00:00.000Z',
  attachedBy: { id: 'p1', displayName: 'A. Rao', roleName: 'Super Admin' },
  showToSchool: false,
};
const paid = (overrides: Parameters<typeof due>[0] = {}) =>
  due({ dueStatus: 2, version: 2, paidDate: '2026-11-01', paymentMode: 3, ...overrides });
const links = (contentType = 'application/pdf') => ({
  previewUrl: 'https://store.test/preview',
  downloadUrl: 'https://store.test/download',
  contentType,
  expiresAt: '2026-11-10T06:05:00.000Z',
});
const pdf = () => new File(['%PDF'], 'receipt.pdf', { type: 'application/pdf' });
const close = vi.fn();
const show = () => renderScreen(<DueSheet id="d1" onClose={close} />);
/** What the browser sends a dialog for Esc. */
const pressEsc = (dialog: HTMLElement) => fireEvent(dialog, new Event('cancel', { cancelable: true }));
const section = () => screen.findByRole('region', { name: 'Payment proof' });

beforeEach(() => {
  for (const fn of [...Object.values(api), upload, openDownload, shrink, close]) fn.mockReset();
  shrink.mockImplementation((file: File) => Promise.resolve(file));
  upload.mockResolvedValue({ id: 'f9' });
  api.get.mockResolvedValue(paid());
});

/** Opens Mark as paid with the mode chosen, ready to submit. */
async function startPaying() {
  api.get.mockResolvedValue(due());
  show();
  await userEvent.click(await screen.findByRole('button', { name: 'Mark as paid' }));
  const dialog = screen.getByRole('dialog', { name: /^Mark / });
  await userEvent.selectOptions(within(dialog).getByLabelText(/Paid by/), 'UPI');
  return dialog;
}

describe('the proof chosen while marking a due paid (PLT-29)', () => {
  it('is uploaded for the Institution of the due, and then sent with the payment', async () => {
    api.markPaid.mockResolvedValue(paid({ paymentProof: PROOF }));
    const dialog = await startPaying();
    expect(within(dialog).getByRole('group', { name: 'Payment proof' })).toBeInTheDocument();
    const file = pdf();
    await userEvent.upload(within(dialog).getByLabelText('Payment proof file'), file);
    expect(within(dialog).getByText('receipt.pdf')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Change file' })).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Mark as paid' }));

    await waitFor(() =>
      expect(api.markPaid).toHaveBeenCalledWith('d1', expect.objectContaining({ proofFileId: 'f9' })),
    );
    expect(upload).toHaveBeenCalledWith({ purpose: 15, institutionId: 'i1' }, file);
  });

  it('is made smaller first, when it is a large picture', async () => {
    api.markPaid.mockResolvedValue(paid());
    const small = new File(['s'], 'slip.jpg', { type: 'image/jpeg' });
    shrink.mockResolvedValue(small);
    const dialog = await startPaying();
    const file = new File(['large picture'], 'slip.jpg', { type: 'image/jpeg' });
    await userEvent.upload(within(dialog).getByLabelText('Payment proof file'), file);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Mark as paid' }));

    await waitFor(() => expect(api.markPaid).toHaveBeenCalledTimes(1));
    expect(shrink).toHaveBeenCalledWith(file, 2560, 'shorter');
    expect(upload).toHaveBeenCalledWith({ purpose: 15, institutionId: 'i1' }, small);
  });

  it.each([
    ['is just small enough to upload', 5_242_880, false],
    ['is still over 5 MB', 5_242_881, true],
  ])('limits the longer side only when the copy that keeps the width %s', async (_name, bytes, again) => {
    api.markPaid.mockResolvedValue(paid());
    const readable = new File([new Uint8Array(bytes)], 'slip.jpg', { type: 'image/jpeg' });
    const smaller = new File(['s'], 'slip.jpg', { type: 'image/jpeg' });
    shrink.mockImplementation((_file: File, _side: number, limited?: string) =>
      Promise.resolve(limited === 'shorter' ? readable : smaller),
    );
    const dialog = await startPaying();
    const file = new File(['wide photo'], 'slip.jpg', { type: 'image/jpeg' });
    await userEvent.upload(within(dialog).getByLabelText('Payment proof file'), file);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Mark as paid' }));

    await waitFor(() => expect(api.markPaid).toHaveBeenCalledTimes(1));
    expect(upload.mock.calls[0]?.[1]).toBe(again ? smaller : readable);
    // The second copy is made from the file as chosen, not from the first copy.
    expect(shrink.mock.calls).toEqual(
      again
        ? [
            [file, 2560, 'shorter'],
            [file, 2560],
          ]
        : [[file, 2560, 'shorter']],
    );
  });

  it('shows why the server did not take the file, beside the field', async () => {
    api.markPaid.mockRejectedValue(
      new ApiError(400, 'VALIDATION_FAILED', 'x', 'req-6', [
        { field: 'proofFileId', code: 'ALREADY_USED', message: 'This file is already a proof of a due' },
      ]),
    );
    const dialog = await startPaying();
    await userEvent.upload(within(dialog).getByLabelText('Payment proof file'), pdf());
    await userEvent.click(within(dialog).getByRole('button', { name: 'Mark as paid' }));

    const group = within(dialog).getByRole('group', { name: 'Payment proof' });
    expect(await within(group).findByText('This file is already a proof of a due')).toBeInTheDocument();
  });

  it('can be left out again, and then nothing is uploaded', async () => {
    api.markPaid.mockResolvedValue(paid());
    const dialog = await startPaying();
    await userEvent.upload(within(dialog).getByLabelText('Payment proof file'), pdf());
    await userEvent.click(within(dialog).getByRole('button', { name: 'Leave it out' }));
    expect(within(dialog).queryByText('receipt.pdf')).not.toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Choose file' })).toHaveFocus();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Mark as paid' }));

    await waitFor(() => expect(api.markPaid).toHaveBeenCalledTimes(1));
    expect(api.markPaid.mock.calls[0]![1]).not.toHaveProperty('proofFileId');
    expect(upload).not.toHaveBeenCalled();
  });

  it('leaves the due unpaid when the upload is refused', async () => {
    upload.mockRejectedValue(new ApiError(413, 'FILE_TOO_LARGE', 'x', 'req-1'));
    const dialog = await startPaying();
    await userEvent.upload(within(dialog).getByLabelText('Payment proof file'), pdf());
    await userEvent.click(within(dialog).getByRole('button', { name: 'Mark as paid' }));

    expect(await within(dialog).findByText(/larger than 5 MB/)).toBeInTheDocument();
    expect(api.markPaid).not.toHaveBeenCalled();
  });

  it('says to leave the proof out when the Society’s data is being deleted', async () => {
    upload.mockRejectedValue(new ApiError(409, 'INVALID_STATE', 'x', 'req-2'));
    const dialog = await startPaying();
    await userEvent.upload(within(dialog).getByLabelText('Payment proof file'), pdf());
    await userEvent.click(within(dialog).getByRole('button', { name: 'Mark as paid' }));

    expect(await within(dialog).findByText(/leave the proof out/)).toBeInTheDocument();
  });
});

describe('the proof of a paid due (PLT-65 to PLT-67)', () => {
  it('is not offered on a due that is still open', async () => {
    api.get.mockResolvedValue(due());
    show();
    expect(await screen.findByRole('button', { name: 'Mark as paid' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Payment proof' })).not.toBeInTheDocument();
  });

  it('can be added later', async () => {
    api.attachProof.mockResolvedValue(paid({ paymentProof: PROOF }));
    show();
    const proof = await section();
    expect(within(proof).getByText(/No proof attached/)).toBeInTheDocument();
    expect(within(proof).queryByRole('button', { name: 'Preview' })).not.toBeInTheDocument();
    api.get.mockResolvedValue(paid({ paymentProof: PROOF }));
    await userEvent.upload(within(proof).getByLabelText('Payment proof file'), pdf());

    await waitFor(() => expect(api.attachProof).toHaveBeenCalledWith('d1', 'f9'));
    expect(await within(proof).findByText(/PDF, 200 KB\. Added by A\. Rao/)).toBeInTheDocument();
    expect(screen.getByText('Payment proof saved')).toBeInTheDocument();
    expect(within(proof).getByRole('button', { name: 'Replace' })).toBeInTheDocument();
  });

  it('says why a file was not taken', async () => {
    upload.mockRejectedValue(new ApiError(415, 'FILE_TYPE_NOT_ALLOWED', 'x', 'req-3'));
    show();
    const proof = await section();
    await userEvent.upload(within(proof).getByLabelText('Payment proof file'), pdf());

    expect(await within(proof).findByText('FILE_TYPE_NOT_ALLOWED')).toBeInTheDocument();
    expect(api.attachProof).not.toHaveBeenCalled();
  });

  it('shows a PDF in the page and saves it from there', async () => {
    api.get.mockResolvedValue(paid({ paymentProof: PROOF }));
    api.proofLinks.mockResolvedValue(links());
    show();
    await userEvent.click(within(await section()).getByRole('button', { name: 'Preview' }));
    const dialog = screen.getByRole('dialog', { name: /^Payment proof for / });
    expect(await within(dialog).findByTitle(/^Payment proof for /)).toHaveAttribute(
      'src',
      'https://store.test/preview',
    );
    await userEvent.click(within(dialog).getByRole('button', { name: 'Download' }));

    await waitFor(() => expect(openDownload).toHaveBeenCalledWith('https://store.test/download'));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: /^Payment proof for / })).not.toBeInTheDocument();
  });

  it('shows a picture as a picture, and says when it does not load', async () => {
    api.get.mockResolvedValue(paid({ paymentProof: { ...PROOF, contentType: 'image/png' } }));
    api.proofLinks.mockResolvedValue(links('image/png'));
    show();
    await userEvent.click(within(await section()).getByRole('button', { name: 'Preview' }));
    const picture = await screen.findByRole('img', { name: /^Payment proof for / });
    expect(picture).toHaveAttribute('src', 'https://store.test/preview');
    fireEvent.error(picture);

    expect(screen.getByText(/could not be loaded/)).toBeInTheDocument();
  });

  it('offers only Download for a PDF where the browser has no viewer', async () => {
    Object.defineProperty(navigator, 'pdfViewerEnabled', { value: false, configurable: true });
    onTestFinished(() => void Reflect.deleteProperty(navigator, 'pdfViewerEnabled'));
    api.get.mockResolvedValue(paid({ paymentProof: PROOF }));
    api.proofLinks.mockResolvedValue(links());
    show();
    await userEvent.click(within(await section()).getByRole('button', { name: 'Preview' }));

    expect(await screen.findByText(/can’t show a PDF here/)).toBeInTheDocument();
    expect(screen.queryByTitle(/^Payment proof for /)).not.toBeInTheDocument();
  });

  it('offers another try when the preview cannot be fetched', async () => {
    api.get.mockResolvedValue(paid({ paymentProof: PROOF }));
    api.proofLinks.mockRejectedValueOnce(new ApiError(404, 'NOT_FOUND', 'x', 'req-4'));
    api.proofLinks.mockResolvedValue(links());
    show();
    await userEvent.click(within(await section()).getByRole('button', { name: 'Preview' }));
    expect(await screen.findByText(/has no proof any more/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByTitle(/^Payment proof for /)).toBeInTheDocument();
  });

  it('is saved without opening it first, and says when that fails', async () => {
    api.get.mockResolvedValue(paid({ paymentProof: PROOF }));
    api.proofLinks.mockRejectedValueOnce(new ApiError(404, 'NOT_FOUND', 'x', 'req-5'));
    api.proofLinks.mockResolvedValue(links());
    show();
    const proof = await section();
    await userEvent.click(within(proof).getByRole('button', { name: 'Download' }));
    expect(await within(proof).findByText(/has no proof any more/)).toBeInTheDocument();
    expect(openDownload).not.toHaveBeenCalled();
    await userEvent.click(within(proof).getByRole('button', { name: 'Download' }));

    await waitFor(() => expect(openDownload).toHaveBeenCalledWith('https://store.test/download'));
  });

  it('closes only its preview or its question on Esc, not the due', async () => {
    api.get.mockResolvedValue(paid({ paymentProof: PROOF }));
    api.proofLinks.mockResolvedValue(links());
    show();
    await userEvent.click(within(await section()).getByRole('button', { name: 'Preview' }));
    pressEsc(screen.getByRole('dialog', { name: /^Payment proof for / }));
    expect(screen.queryByRole('dialog', { name: /^Payment proof for / })).not.toBeInTheDocument();

    await userEvent.click(within(await section()).getByRole('button', { name: 'Remove' }));
    pressEsc(screen.getByRole('dialog', { name: 'Remove the payment proof?' }));
    expect(screen.queryByRole('dialog', { name: 'Remove the payment proof?' })).not.toBeInTheDocument();
    expect(close).not.toHaveBeenCalled();
  });

  it('says inside the preview that a Download from there failed', async () => {
    api.get.mockResolvedValue(paid({ paymentProof: PROOF }));
    api.proofLinks.mockResolvedValueOnce(links());
    api.proofLinks.mockRejectedValue(new ApiError(404, 'NOT_FOUND', 'x', 'req-7'));
    show();
    await userEvent.click(within(await section()).getByRole('button', { name: 'Preview' }));
    const dialog = screen.getByRole('dialog', { name: /^Payment proof for / });
    await within(dialog).findByTitle(/^Payment proof for /);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Download' }));

    expect(await within(dialog).findByText(/has no proof any more/)).toBeInTheDocument();
    expect(screen.getAllByText(/has no proof any more/)).toHaveLength(1);
  });

  it('asks for the preview once, however often the window is left and come back to', async () => {
    api.get.mockResolvedValue(paid({ paymentProof: PROOF }));
    api.proofLinks.mockResolvedValue(links());
    show();
    await userEvent.click(within(await section()).getByRole('button', { name: 'Preview' }));
    await screen.findByTitle(/^Payment proof for /);
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    onTestFinished(() => focusManager.setFocused(undefined));

    expect(api.proofLinks).toHaveBeenCalledTimes(1);
  });

  it('says why it could not be replaced or removed', async () => {
    api.get.mockResolvedValue(paid({ paymentProof: PROOF }));
    api.attachProof.mockRejectedValue(new ApiError(409, 'INVALID_STATE', 'x', 'req-8'));
    api.removeProof.mockRejectedValue(new ApiError(404, 'NOT_FOUND', 'x', 'req-9'));
    show();
    const proof = await section();
    await userEvent.upload(within(proof).getByLabelText('Payment proof file'), pdf());
    expect(await within(proof).findByText(/data is being deleted/)).toBeInTheDocument();
    await userEvent.click(within(proof).getByRole('button', { name: 'Remove' }));
    const confirm = screen.getByRole('dialog', { name: 'Remove the payment proof?' });
    await userEvent.click(within(confirm).getByRole('button', { name: 'Remove proof' }));

    expect(await within(confirm).findByText(/has no proof any more/)).toBeInTheDocument();
  });

  it('is removed only after confirming', async () => {
    api.get.mockResolvedValue(paid({ paymentProof: PROOF }));
    api.removeProof.mockResolvedValue(paid());
    show();
    await userEvent.click(within(await section()).getByRole('button', { name: 'Remove' }));
    const confirm = screen.getByRole('dialog', { name: 'Remove the payment proof?' });
    await userEvent.click(within(confirm).getByRole('button', { name: 'Cancel' }));
    expect(api.removeProof).not.toHaveBeenCalled();

    await userEvent.click(within(await section()).getByRole('button', { name: 'Remove' }));
    api.get.mockResolvedValue(paid());
    await userEvent.click(screen.getByRole('button', { name: 'Remove proof' }));

    await waitFor(() => expect(api.removeProof).toHaveBeenCalledWith('d1'));
    expect(await screen.findByText(/No proof attached/)).toBeInTheDocument();
    expect(screen.getByText('Payment proof removed')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add proof' })).toHaveFocus();
  });
});
