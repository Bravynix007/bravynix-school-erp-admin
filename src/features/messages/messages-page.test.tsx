import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/api-error';
import { renderScreen } from '@/test/render';
import type * as MessagesApiModule from './messages-api';
import { MessagesPage } from './messages-page';

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

const api = vi.hoisted(() => ({ list: vi.fn(), send: vi.fn() }));
vi.mock('./messages-api', async (original) => ({
  ...(await original<typeof MessagesApiModule>()),
  messagesApi: api,
}));

const message = {
  id: 'm1',
  audienceType: 1 as const,
  title: 'Price change',
  body: 'The new price starts in April.',
  recipientCount: 4,
  createdBy: { id: 'p1', displayName: 'A. Rao', roleName: 'Super Admin' },
  createdAt: '2026-12-24T08:00:00.000Z',
};
const page = (items: object[]) => ({
  items,
  meta: { page: 1, limit: 20, totalItems: items.length, totalPages: items.length ? 1 : 0 },
});

beforeEach(() => {
  api.list.mockReset();
  api.send.mockReset();
  api.list.mockResolvedValue(page([]));
  window.history.replaceState(null, '', '/messages/');
});

/** Opens the form and fills it in, leaving it unsent. */
async function write() {
  await userEvent.click(await screen.findByRole('button', { name: 'New message' }));
  const form = screen.getByRole('dialog');
  await userEvent.selectOptions(within(form).getByLabelText(/Who gets it/), '3');
  await userEvent.type(within(form).getByLabelText(/^Title/), 'Maintenance');
  await userEvent.type(within(form).getByLabelText(/^Message/), 'Down on Sunday.');
  await userEvent.click(within(form).getByRole('button', { name: 'Review' }));
  return screen.getByRole('dialog');
}

describe('MessagesPage', () => {
  it('lists what was sent, to whom and by whom', async () => {
    api.list.mockResolvedValue(page([message]));
    renderScreen(<MessagesPage />);
    const table = await screen.findByRole('table', { name: 'Messages sent' });
    expect(within(table).getByText('Price change')).toBeInTheDocument();
    expect(within(table).getByText('The new price starts in April.')).toBeInTheDocument();
    expect(within(table).getByText('Owners')).toBeInTheDocument();
    expect(within(table).getByText('4')).toBeInTheDocument();
    expect(within(table).getByText(/A. Rao/)).toBeInTheDocument();
    expect(api.list).toHaveBeenCalledWith(1, 20);
  });

  it('says so when nothing has been sent', async () => {
    renderScreen(<MessagesPage />);
    expect(await screen.findByText('No messages yet')).toBeInTheDocument();
  });

  it('says the list could not be read, and reads it again on request', async () => {
    api.list.mockRejectedValueOnce(new ApiError(500, 'INTERNAL_ERROR', 'x', 'req-1'));
    renderScreen(<MessagesPage />);
    expect(await screen.findByText('INTERNAL_ERROR')).toBeInTheDocument();
    expect(screen.queryByText('No messages yet')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Try again|Retry/ }));
    expect(await screen.findByText('No messages yet')).toBeInTheDocument();
  });

  it('writes a large number of people the Indian way, and reads the next page when asked', async () => {
    api.list.mockResolvedValue({
      items: [{ ...message, recipientCount: 116309 }],
      meta: { page: 1, limit: 20, totalItems: 25, totalPages: 2 },
    });
    renderScreen(<MessagesPage />);
    expect(await screen.findByText('1,16,309')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Next/ }));
    await waitFor(() => expect(api.list).toHaveBeenLastCalledWith(2, 20));
  });

  it('does not move on until who gets it, the title and the message are filled in', async () => {
    renderScreen(<MessagesPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'New message' }));
    const form = screen.getByRole('dialog');
    await userEvent.click(within(form).getByRole('button', { name: 'Review' }));
    expect(within(form).getByText('Choose who gets it.')).toBeInTheDocument();
    expect(within(form).getByText('Write a title.')).toBeInTheDocument();
    expect(within(form).getByText('Write the message.')).toBeInTheDocument();
    expect(api.send).not.toHaveBeenCalled();

    await userEvent.type(within(form).getByLabelText(/^Title/), 'M');
    expect(within(form).queryByText('Write a title.')).not.toBeInTheDocument();
  });

  it('takes no more than the title and message may hold', async () => {
    renderScreen(<MessagesPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'New message' }));
    const form = screen.getByRole('dialog');
    for (const [label, limit] of [
      [/^Title/, 100],
      [/^Message/, 1000],
    ] as const) {
      const field = within(form).getByLabelText(label);
      await userEvent.click(field);
      await userEvent.paste('x'.repeat(limit + 5));
      expect(field).toHaveValue('x'.repeat(limit));
    }
  });

  it('shows what goes to whom before sending, then sends it once', async () => {
    api.send.mockResolvedValue({ id: 'm2', recipientCount: 12 });
    renderScreen(<MessagesPage />);
    const confirm = await write();
    expect(
      within(confirm).getByText(/everyone, parents included, of every active school/),
    ).toBeInTheDocument();
    expect(within(confirm).getByText('Down on Sunday.')).toBeInTheDocument();
    expect(within(confirm).getByRole('button', { name: 'Back' })).toHaveFocus();
    expect(api.send).not.toHaveBeenCalled();

    await userEvent.click(within(confirm).getByRole('button', { name: 'Send' }));
    expect(await screen.findByText('Sending to 12 people')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.send).toHaveBeenCalledExactlyOnceWith(
      { audienceType: 3, title: 'Maintenance', body: 'Down on Sunday.' },
      expect.any(String),
    );
    // The list is read again, with the message just sent.
    await waitFor(() => expect(api.list).toHaveBeenCalledTimes(2));
  });

  it('goes back to the form with what was written', async () => {
    renderScreen(<MessagesPage />);
    const confirm = await write();
    await userEvent.click(within(confirm).getByRole('button', { name: 'Back' }));
    const form = screen.getByRole('dialog');
    expect(within(form).getByLabelText(/^Title/)).toHaveValue('Maintenance');
    expect(within(form).getByLabelText(/Who gets it/)).toHaveValue('3');
  });

  it('forgets a failed send once the person goes back to the form', async () => {
    api.send.mockRejectedValue(new ApiError(500, 'INTERNAL_ERROR', 'x', 'req-8'));
    renderScreen(<MessagesPage />);
    const confirm = await write();
    await userEvent.click(within(confirm).getByRole('button', { name: 'Send' }));
    const error = await within(confirm).findByRole('alert');
    // The error stands above the message, where a long one cannot push it out of sight.
    expect(error.compareDocumentPosition(within(confirm).getByText('Down on Sunday.'))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    await userEvent.click(within(confirm).getByRole('button', { name: 'Back' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Review' }));
    expect(within(screen.getByRole('dialog')).queryByRole('alert')).not.toBeInTheDocument();
  });

  it('sends the same key again after a failure that may have got through, so nobody is told twice', async () => {
    api.send
      .mockRejectedValueOnce(new ApiError(500, 'INTERNAL_ERROR', 'x', 'req-9'))
      .mockResolvedValue({ id: 'm2', recipientCount: 1 });
    renderScreen(<MessagesPage />);
    const confirm = await write();
    await userEvent.click(within(confirm).getByRole('button', { name: 'Send' }));
    expect(await within(confirm).findByText(/nobody is told twice/)).toBeInTheDocument();
    await userEvent.click(within(confirm).getByRole('button', { name: 'Send' }));
    expect(await screen.findByText('Sending to 1 person')).toBeInTheDocument();
    expect(api.send.mock.calls[1]![1]).toBe(api.send.mock.calls[0]![1]);
  });
});
