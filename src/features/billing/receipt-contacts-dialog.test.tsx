import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { ApiError } from '@/lib/api/api-error';
import { renderScreen } from '@/test/render';
import type * as DuesApiModule from './dues-api';
import { ReceiptContactsDialog } from './receipt-contacts-dialog';
import type { ReceiptContacts } from './types';

const api = vi.hoisted(() => ({ receiptContacts: vi.fn(), setReceiptContacts: vi.fn() }));
vi.mock('./dues-api', async (original) => ({
  ...(await original<typeof DuesApiModule>()),
  duesApi: api,
}));

const saved = (changes: Partial<ReceiptContacts> = {}): ReceiptContacts => ({
  email: 'support@bravynix.test',
  phone: '+91 90000 00000',
  address: null,
  version: 1,
  ...changes,
});

const onClose = vi.fn();

async function openForm() {
  renderScreen(<ReceiptContactsDialog onClose={onClose} />);
  // The form is its own dialog, in place of the one that shows the read going on.
  await screen.findByLabelText(/^Email/);
  const dialog = screen.getByRole('dialog', { name: 'Receipt details' });
  return {
    dialog,
    email: within(dialog).getByLabelText(/^Email/),
    phone: within(dialog).getByLabelText(/^Phone/),
    address: within(dialog).getByLabelText(/^Address/),
    save: within(dialog).getByRole('button', { name: 'Save' }),
  };
}

beforeEach(() => {
  api.receiptContacts.mockReset().mockResolvedValue(saved());
  api.setReceiptContacts.mockReset().mockResolvedValue(saved({ version: 2 }));
  onClose.mockReset();
});

describe('ReceiptContactsDialog', () => {
  it('shows what receipts print now and saves all three details, an emptied one as none', async () => {
    const user = userEvent.setup();
    const form = await openForm();
    expect(form.email).toHaveValue('support@bravynix.test');
    expect(form.phone).toHaveValue('+91 90000 00000');
    expect(form.address).toHaveValue('');

    await user.clear(form.email);
    await user.type(form.email, ' help@bravynix.test ');
    await user.clear(form.phone);
    await user.type(form.address, '12 Temple Road, Mysuru 570001');
    await user.click(form.save);

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(api.setReceiptContacts).toHaveBeenCalledWith({
      version: 1,
      email: 'help@bravynix.test',
      phone: null,
      address: '12 Temple Road, Mysuru 570001',
    });
    expect(await screen.findByText('Saved the receipt details')).toBeInTheDocument();
  });

  it('saves under the version it read, and reads again when opened again', async () => {
    api.receiptContacts.mockResolvedValue(saved({ version: 7 }));
    const user = userEvent.setup();
    function Opener() {
      const [open, setOpen] = useState(false);
      return open ? (
        <ReceiptContactsDialog onClose={() => setOpen(false)} />
      ) : (
        <button onClick={() => setOpen(true)}>Open</button>
      );
    }
    // Not renderScreen: its client forgets every query at once, and here forgetting is the dialog's own doing.
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ToastProvider>
          <Opener />
        </ToastProvider>
      </QueryClientProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'Open' }));
    await user.type(await screen.findByLabelText(/^Address/), '4 Church Street');
    api.receiptContacts.mockResolvedValue(saved({ version: 8, address: '4 Church Street' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(api.setReceiptContacts).toHaveBeenCalledWith(expect.objectContaining({ version: 7 }));

    await user.click(await screen.findByRole('button', { name: 'Open' }));
    expect(await screen.findByLabelText(/^Address/)).toHaveValue('4 Church Street');
  });

  it('says which characters an address may use when the server refuses one', async () => {
    api.setReceiptContacts.mockRejectedValue(
      new ApiError(400, 'VALIDATION_FAILED', 'no', 'r1', [
        { field: 'address', code: 'INVALID_VALUE', message: 'Invalid value' },
      ]),
    );
    const user = userEvent.setup();
    const form = await openForm();
    await user.type(form.address, 'Road 🏫');
    await user.click(form.save);
    expect(await within(form.dialog).findByText(/Use English or an Indian language/)).toBeInTheDocument();
  });

  it('closes without a write when nothing changed', async () => {
    const user = userEvent.setup();
    const form = await openForm();
    await user.click(form.save);
    expect(onClose).toHaveBeenCalled();
    expect(api.setReceiptContacts).not.toHaveBeenCalled();
  });

  it.each([
    ['', '', 'Add the email the receipt prints.'],
    ['not-an-email', '', 'Write an email like name@example.com.'],
    ['ಸಹಾಯ@bravynix.test', '', 'Write an email like name@example.com.'],
    ['help@bravynix.test', '12', 'Use 6 to 20 digits, with spaces, brackets, hyphens or a leading +.'],
    [
      'help@bravynix.test',
      '90000 0000a',
      'Use 6 to 20 digits, with spaces, brackets, hyphens or a leading +.',
    ],
  ])('refuses the email "%s" with the phone "%s" before sending', async (email, phone, message) => {
    const user = userEvent.setup();
    const form = await openForm();
    await user.clear(form.email);
    if (email) await user.type(form.email, email);
    await user.clear(form.phone);
    if (phone) await user.type(form.phone, phone);
    await user.click(form.save);
    expect(within(form.dialog).getByText(message)).toBeInTheDocument();
    expect(api.setReceiptContacts).not.toHaveBeenCalled();
  });

  it('takes a number written with brackets and hyphens', async () => {
    const user = userEvent.setup();
    const form = await openForm();
    await user.clear(form.phone);
    await user.type(form.phone, '(080) 2345-6789');
    await user.click(form.save);
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(api.setReceiptContacts).toHaveBeenCalledWith(
      expect.objectContaining({ phone: '(080) 2345-6789' }),
    );
  });

  it('shows what the server refused under its field, until that is edited', async () => {
    api.setReceiptContacts.mockRejectedValue(
      new ApiError(400, 'VALIDATION_FAILED', 'no', 'r1', [
        { field: 'email', code: 'INVALID_FORMAT', message: 'Not an email address' },
      ]),
    );
    const user = userEvent.setup();
    const form = await openForm();
    await user.type(form.email, 'x');
    await user.click(form.save);
    expect(await within(form.dialog).findByText('Not an email address')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();

    await user.type(form.email, 'y');
    expect(within(form.dialog).queryByText('Not an email address')).not.toBeInTheDocument();
    expect(within(form.dialog).queryByRole('alert')).not.toBeInTheDocument();
  });

  it('starts again from what is saved when someone else changed it', async () => {
    api.setReceiptContacts.mockRejectedValueOnce(new ApiError(409, 'VERSION_CONFLICT', 'no', 'r1'));
    const user = userEvent.setup();
    const form = await openForm();
    await user.type(form.address, 'Old Road');
    await user.click(form.save);
    api.receiptContacts.mockResolvedValue(saved({ version: 2, email: 'new@bravynix.test' }));
    await user.click(await within(form.dialog).findByRole('button', { name: 'Reload' }));

    await waitFor(() => expect(screen.getByLabelText(/^Email/)).toHaveValue('new@bravynix.test'));
    expect(screen.getByLabelText(/^Address/)).toHaveValue('');
    expect(within(screen.getByRole('dialog')).queryByRole('alert')).not.toBeInTheDocument();
  });

  it('can be read again after a failed read, or left', async () => {
    api.receiptContacts.mockRejectedValueOnce(new ApiError(500, 'INTERNAL_ERROR', 'no', 'r1'));
    const user = userEvent.setup();
    renderScreen(<ReceiptContactsDialog onClose={onClose} />);
    await user.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByLabelText(/^Email/)).toHaveValue('support@bravynix.test');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('says so when the account may not see them', async () => {
    api.receiptContacts.mockRejectedValue(new ApiError(403, 'FORBIDDEN', 'no', 'r1'));
    renderScreen(<ReceiptContactsDialog onClose={onClose} />);
    expect(await screen.findByText(/don't have access|do not have access/i)).toBeInTheDocument();
  });
});
