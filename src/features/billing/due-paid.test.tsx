import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/api-error';
import type * as UploadFileModule from '@/lib/files/upload-file';
import { due } from '@/test/dues';
import { renderScreen } from '@/test/render';
import { DueSheet } from './due-sheet';

const api = vi.hoisted(() => ({
  get: vi.fn(),
  markPaid: vi.fn(),
  correctPayment: vi.fn(),
  undoPayment: vi.fn(),
  showProof: vi.fn(),
  removeProof: vi.fn(),
  attachProof: vi.fn(),
  withdrawReceipt: vi.fn(),
  issueReceipt: vi.fn(),
  receiptLinks: vi.fn(),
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

const RECEIPT = { issuedAt: '2026-11-02T05:00:00.000Z', withdrawnAt: null };
const TAKEN_BACK = { ...RECEIPT, withdrawnAt: '2026-11-03T05:00:00.000Z' };
const PROOF = {
  contentType: 'application/pdf',
  sizeBytes: 204800,
  attachedAt: '2026-11-02T05:00:00.000Z',
  attachedBy: { id: 'p1', displayName: 'A. Rao', roleName: 'Super Admin' },
  showToSchool: false,
};
const paid = (overrides: Parameters<typeof due>[0] = {}) =>
  due({
    dueStatus: 2,
    version: 2,
    paidDate: '2026-11-01',
    paymentMode: 3,
    paymentReference: 'UPI 17',
    receipt: RECEIPT,
    ...overrides,
  });
const links = {
  previewUrl: 'https://store.test/preview',
  downloadUrl: 'https://store.test/download',
  contentType: 'application/pdf',
  expiresAt: '2026-11-10T06:05:00.000Z',
};
const refusal = (status: number, code: string) => new ApiError(status, code, code, 'req-1');

const show = () => renderScreen(<DueSheet id="d1" onClose={vi.fn()} />);
const receiptSection = () => screen.findByRole('region', { name: 'Receipt' });
const proofSection = () => screen.findByRole('region', { name: 'Payment proof' });
const press = async (name: string, within_: HTMLElement = document.body) =>
  userEvent.click(await within(within_).findByRole('button', { name }));

beforeEach(() => {
  for (const fn of [...Object.values(api), upload, openDownload]) fn.mockReset();
  api.get.mockResolvedValue(paid());
});

describe('the receipt of a paid due (PLT-68, PLT-69, PLT-72)', () => {
  it('says when it was issued, in India time, and saves it', async () => {
    api.receiptLinks.mockResolvedValue(links);
    show();
    const section = await receiptSection();
    expect(section).toHaveTextContent('Issued on 02-11-2026 10:30. The Society’s Owners can download it.');
    await press('Download', section);
    await waitFor(() => expect(openDownload).toHaveBeenCalledWith(links.downloadUrl));
    expect(api.proofLinks).not.toHaveBeenCalled();
  });

  it('previews it in the page, asking for the links only then', async () => {
    api.receiptLinks.mockResolvedValue(links);
    show();
    const section = await receiptSection();
    expect(api.receiptLinks).not.toHaveBeenCalled();
    await press('Preview', section);
    const dialog = screen.getByRole('dialog', { name: 'Receipt for BNX/FY2026-27/0007' });
    expect(await within(dialog).findByTitle('Receipt for BNX/FY2026-27/0007')).toHaveAttribute(
      'src',
      links.previewUrl,
    );
  });

  it('is taken back only after asking, and then offered to be issued again', async () => {
    api.withdrawReceipt.mockResolvedValue(paid({ receipt: TAKEN_BACK }));
    show();
    await press('Take back', await receiptSection());
    expect(api.withdrawReceipt).not.toHaveBeenCalled();
    const dialog = screen.getByRole('dialog', { name: 'Take back the receipt?' });
    api.get.mockResolvedValue(paid({ receipt: TAKEN_BACK }));
    await press('Take back receipt', dialog);
    expect(await screen.findByText('Receipt taken back')).toBeInTheDocument();
    const section = await receiptSection();
    const heading = within(section).getByRole('heading', { name: 'Receipt' });
    expect(heading).toHaveFocus();
    expect(section).toHaveTextContent(
      'Taken back 03-11-2026 10:30. The Society’s Owners are not offered it.',
    );
    expect(within(section).queryByRole('button', { name: 'Download' })).not.toBeInTheDocument();

    api.issueReceipt.mockResolvedValue(paid());
    api.get.mockResolvedValue(paid());
    await press('Issue again', section);
    expect(await screen.findByText('Receipt issued again')).toBeInTheDocument();
    expect(heading).toHaveFocus();
    expect(await within(section).findByRole('button', { name: 'Download' })).toBeInTheDocument();
  });

  it('keeps the question open and says why when taking it back is refused', async () => {
    api.withdrawReceipt.mockRejectedValue(refusal(404, 'NOT_FOUND'));
    show();
    await press('Take back', await receiptSection());
    const dialog = screen.getByRole('dialog', { name: 'Take back the receipt?' });
    await press('Take back receipt', dialog);
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('This receipt was taken back.');
  });

  it.each(['Preview', 'Download'])(
    'offers Reload when %s is refused because the payment was undone meanwhile',
    async (action) => {
      api.receiptLinks.mockRejectedValue(refusal(409, 'INVALID_STATE'));
      show();
      await press(action, await receiptSection());
      const reload = await screen.findByRole('button', { name: 'Reload' });
      expect(screen.getByText(/This due is not paid any more/)).toBeInTheDocument();
      api.get.mockResolvedValue(due({ version: 3 }));
      await userEvent.click(reload);
      expect(await screen.findByRole('button', { name: 'Mark as paid' })).toBeInTheDocument();
      expect(screen.queryByRole('region', { name: 'Receipt' })).not.toBeInTheDocument();
      expect(
        screen.queryByRole('dialog', { name: 'Receipt for BNX/FY2026-27/0007' }),
      ).not.toBeInTheDocument();
    },
  );

  it('closes the question and reads the due again on Reload after it was already taken back', async () => {
    api.withdrawReceipt.mockRejectedValue(refusal(404, 'NOT_FOUND'));
    show();
    await press('Take back', await receiptSection());
    const dialog = screen.getByRole('dialog', { name: 'Take back the receipt?' });
    await press('Take back receipt', dialog);
    api.get.mockResolvedValue(paid({ receipt: TAKEN_BACK }));
    await press('Reload', dialog);
    expect(screen.queryByRole('dialog', { name: 'Take back the receipt?' })).not.toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Issue again' })).toBeInTheDocument();
  });

  it('offers Reload when issuing again is refused', async () => {
    api.get.mockResolvedValue(paid({ receipt: TAKEN_BACK }));
    api.issueReceipt.mockRejectedValue(refusal(409, 'INVALID_STATE'));
    show();
    const section = await receiptSection();
    await press('Issue again', section);
    const reload = await within(section).findByRole('button', { name: 'Reload' });
    api.get.mockResolvedValue(due({ version: 3 }));
    await userEvent.click(reload);
    expect(await screen.findByRole('button', { name: 'Mark as paid' })).toBeInTheDocument();
  });

  it('has no section while the due is not paid', async () => {
    api.get.mockResolvedValue(due());
    show();
    await screen.findByRole('button', { name: 'Mark as paid' });
    expect(screen.queryByRole('region', { name: 'Receipt' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Undo payment' })).not.toBeInTheDocument();
  });
});

describe('putting a payment right (PLT-70, PLT-71)', () => {
  it('starts from what was recorded and saves the change, leaving out an emptied reference', async () => {
    api.correctPayment.mockResolvedValue(paid({ paymentMode: 1 }));
    show();
    await press('Correct payment');
    const dialog = screen.getByRole('dialog', { name: 'Correct the payment of BNX/FY2026-27/0007' });
    expect(within(dialog).getByLabelText(/Paid on/)).toHaveValue('2026-11-01');
    expect(within(dialog).getByLabelText('Reference')).toHaveValue('UPI 17');
    await userEvent.selectOptions(within(dialog).getByLabelText(/Paid by/), 'Cash');
    await userEvent.clear(within(dialog).getByLabelText('Reference'));
    await press('Save', dialog);
    await waitFor(() =>
      expect(api.correctPayment).toHaveBeenCalledWith('d1', {
        version: 2,
        paidDate: '2026-11-01',
        paymentMode: 1,
      }),
    );
    expect(await screen.findByText('Payment corrected')).toBeInTheDocument();
  });

  it('checks the date before asking, and offers Reload when someone else changed the due', async () => {
    api.correctPayment.mockRejectedValue(refusal(409, 'VERSION_CONFLICT'));
    show();
    await press('Correct payment');
    const dialog = screen.getByRole('dialog', { name: /^Correct / });
    await userEvent.clear(within(dialog).getByLabelText(/Paid on/));
    await press('Save', dialog);
    expect(within(dialog).getByText('Choose the day it was paid.')).toBeInTheDocument();
    // The receipt was issued on 2 Nov, so no payment on it can be later.
    expect(within(dialog).getByLabelText(/Paid on/)).toHaveAttribute('max', '2026-11-02');
    await userEvent.type(within(dialog).getByLabelText(/Paid on/), '2026-11-03');
    await press('Save', dialog);
    expect(
      within(dialog).getByText('It cannot be after the day on the receipt, 02-11-2026.'),
    ).toBeInTheDocument();
    expect(api.correctPayment).not.toHaveBeenCalled();
    await userEvent.clear(within(dialog).getByLabelText(/Paid on/));
    await userEvent.type(within(dialog).getByLabelText(/Paid on/), '2026-10-30');
    await press('Save', dialog);
    await press('Reload', dialog);
    expect(screen.queryByRole('dialog', { name: /^Correct / })).not.toBeInTheDocument();
  });

  it('says that a due which is no longer paid cannot be corrected', async () => {
    api.correctPayment.mockRejectedValue(refusal(409, 'INVALID_STATE'));
    show();
    await press('Correct payment');
    const dialog = screen.getByRole('dialog', { name: /^Correct / });
    await press('Save', dialog);
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'This due is not paid any more. Reload to see it.',
    );
  });

  it('offers Reload when someone else changed the due before the undo', async () => {
    api.undoPayment.mockRejectedValue(refusal(409, 'VERSION_CONFLICT'));
    show();
    await press('Undo payment');
    const dialog = screen.getByRole('dialog', { name: /^Undo / });
    await press('Undo payment', dialog);
    api.get.mockResolvedValue(due({ version: 3 }));
    await press('Reload', dialog);
    expect(screen.queryByRole('dialog', { name: /^Undo / })).not.toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Mark as paid' })).toBeInTheDocument();
  });

  it('undoes a payment only after asking, and the due is open again', async () => {
    api.undoPayment.mockResolvedValue(due({ version: 3 }));
    show();
    await press('Undo payment');
    const dialog = screen.getByRole('dialog', { name: 'Undo the payment of BNX/FY2026-27/0007?' });
    expect(dialog).toHaveTextContent('Its receipt and payment proof are removed.');
    expect(api.undoPayment).not.toHaveBeenCalled();
    api.get.mockResolvedValue(due({ version: 3 }));
    await press('Undo payment', dialog);
    await waitFor(() => expect(api.undoPayment).toHaveBeenCalledWith('d1', 2));
    expect(await screen.findByText('Payment undone')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Mark as paid' })).toBeInTheDocument();
  });

  it('says why an undo was refused', async () => {
    api.undoPayment.mockRejectedValue(refusal(409, 'INVALID_STATE'));
    show();
    await press('Undo payment');
    const dialog = screen.getByRole('dialog', { name: /^Undo / });
    await press('Undo payment', dialog);
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('This due is not paid any more.');
  });
});

describe('showing the proof to the school (PLT-73)', () => {
  const withProof = (showToSchool: boolean) => paid({ paymentProof: { ...PROOF, showToSchool } });

  it('is off until switched on, and says who can see it', async () => {
    api.get.mockResolvedValue(withProof(false));
    api.showProof.mockResolvedValue(withProof(true));
    show();
    const section = await proofSection();
    const toggle = within(section).getByRole('switch', { name: 'Show to school' });
    expect(toggle).not.toBeChecked();
    expect(section).toHaveTextContent('Only BravyNix admins can see it.');
    api.get.mockResolvedValue(withProof(true));
    await userEvent.click(toggle);
    await waitFor(() => expect(api.showProof).toHaveBeenCalledWith('d1', true));
    expect(await screen.findByText('The school can now open the proof')).toBeInTheDocument();
    expect(section).toHaveTextContent('The Society’s Owners can open it.');
    expect(toggle).toBeChecked();
  });

  it('stays as it was and says why when the change is refused', async () => {
    api.get.mockResolvedValue(withProof(true));
    api.showProof.mockRejectedValue(refusal(404, 'NOT_FOUND'));
    show();
    const section = await proofSection();
    await userEvent.click(within(section).getByRole('switch', { name: 'Show to school' }));
    expect(api.showProof).toHaveBeenCalledWith('d1', false);
    expect(await within(section).findByRole('alert')).toHaveTextContent('This due has no proof any more.');
    expect(within(section).getByRole('switch', { name: 'Show to school' })).toBeChecked();
  });

  it('shows the new choice while it is being saved', async () => {
    api.get.mockResolvedValue(withProof(false));
    api.showProof.mockReturnValue(new Promise(() => {}));
    show();
    const toggle = within(await proofSection()).getByRole('switch', { name: 'Show to school' });
    await userEvent.click(toggle);
    expect(toggle).toBeChecked();
  });

  it('shows what was saved even when the due cannot be read again', async () => {
    api.get.mockResolvedValue(withProof(true));
    api.showProof.mockResolvedValue(withProof(false));
    show();
    const section = await proofSection();
    api.get.mockRejectedValue(refusal(500, 'INTERNAL_ERROR'));
    await userEvent.click(within(section).getByRole('switch', { name: 'Show to school' }));
    expect(await screen.findByText('The proof is hidden from the school')).toBeInTheDocument();
    expect(within(section).getByRole('switch', { name: 'Show to school' })).not.toBeChecked();
    expect(section).toHaveTextContent('Only BravyNix admins can see it.');
  });

  it('forgets why the switch was refused once the proof is removed', async () => {
    api.get.mockResolvedValue(withProof(true));
    api.showProof.mockRejectedValue(refusal(404, 'NOT_FOUND'));
    api.removeProof.mockResolvedValue(paid());
    show();
    const section = await proofSection();
    await userEvent.click(within(section).getByRole('switch', { name: 'Show to school' }));
    await within(section).findByRole('alert');
    await press('Remove', section);
    api.get.mockResolvedValue(paid());
    await press('Remove proof', screen.getByRole('dialog', { name: 'Remove the payment proof?' }));
    expect(await screen.findByText('Payment proof removed')).toBeInTheDocument();
    expect(section).toHaveTextContent('No proof attached.');
    expect(within(section).queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows that the proof is shown after all when the answer to the switch is lost', async () => {
    api.get.mockResolvedValue(withProof(false));
    api.showProof.mockRejectedValue(ApiError.network(new TypeError('Failed to fetch')));
    show();
    const section = await proofSection();
    api.get.mockResolvedValue(withProof(true));
    await userEvent.click(within(section).getByRole('switch', { name: 'Show to school' }));
    expect(await within(section).findByRole('alert')).toHaveTextContent("Can't reach the server.");
    await waitFor(() =>
      expect(within(section).getByRole('switch', { name: 'Show to school' })).toBeChecked(),
    );
    expect(section).toHaveTextContent('The Society’s Owners can open it.');
    await press('Reload', section);
    expect(within(section).queryByRole('alert')).not.toBeInTheDocument();
  });

  it('says both causes when a proof cannot be replaced, and Reload shows the due as it now is', async () => {
    api.get.mockResolvedValue(withProof(false));
    upload.mockResolvedValue({ id: 'f9' });
    api.attachProof.mockRejectedValue(refusal(409, 'INVALID_STATE'));
    show();
    const section = await proofSection();
    await userEvent.upload(
      within(section).getByLabelText('Payment proof file'),
      new File(['%PDF'], 'slip.pdf', { type: 'application/pdf' }),
    );
    expect(await within(section).findByRole('alert')).toHaveTextContent(
      'This due is not paid any more, or this Society’s data is being deleted, so no proof can be added.',
    );
    api.get.mockResolvedValue(due({ version: 3 }));
    await press('Reload', section);
    expect(await screen.findByRole('button', { name: 'Mark as paid' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Payment proof' })).not.toBeInTheDocument();
  });

  it.each([
    ['ticked', true, { showProofToSchool: true }],
    ['not ticked', false, {}],
  ])('is sent with the payment when %s while marking a due paid', async (_case, tick, sent) => {
    api.get.mockResolvedValue(due());
    api.markPaid.mockResolvedValue(withProof(tick));
    upload.mockResolvedValue({ id: 'f9' });
    show();
    await press('Mark as paid');
    const dialog = screen.getByRole('dialog', { name: /^Mark / });
    expect(within(dialog).queryByRole('checkbox', { name: 'Show to school' })).not.toBeInTheDocument();
    await userEvent.selectOptions(within(dialog).getByLabelText(/Paid by/), 'UPI');
    await userEvent.upload(
      within(dialog).getByLabelText('Payment proof file'),
      new File(['%PDF'], 'slip.pdf', { type: 'application/pdf' }),
    );
    const box = within(dialog).getByRole('checkbox', { name: 'Show to school' });
    expect(box).not.toBeChecked();
    if (tick) await userEvent.click(box);
    await press('Mark as paid', dialog);
    await waitFor(() =>
      expect(api.markPaid).toHaveBeenCalledWith('d1', {
        version: 1,
        paidDate: expect.any(String),
        paymentMode: 3,
        proofFileId: 'f9',
        ...sent,
      }),
    );
  });
});
