import { fireEvent, screen, waitFor, within } from '@testing-library/react';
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

const openDownload = vi.hoisted(() => vi.fn());
vi.mock('@/lib/files/open-download', () => ({ openDownload }));

const PROOF = {
  fileId: 'f1',
  contentType: 'application/pdf',
  sizeBytes: 204800,
  attachedAt: '2026-11-02T05:00:00.000Z',
  attachedBy: { id: 'p1', displayName: 'A. Rao', roleName: 'Super Admin' },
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
const show = () => renderScreen(<DueSheet id="d1" onClose={vi.fn()} />);
const section = () => screen.findByRole('region', { name: 'Payment proof' });

beforeEach(() => {
  for (const fn of [...Object.values(api), upload, openDownload]) fn.mockReset();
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

  it('can be left out again, and then nothing is uploaded', async () => {
    api.markPaid.mockResolvedValue(paid());
    const dialog = await startPaying();
    await userEvent.upload(within(dialog).getByLabelText('Payment proof file'), pdf());
    await userEvent.click(within(dialog).getByRole('button', { name: 'Leave it out' }));
    expect(within(dialog).queryByText('receipt.pdf')).not.toBeInTheDocument();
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
  });
});
