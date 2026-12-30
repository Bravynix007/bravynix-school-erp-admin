import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { ApiError } from '@/lib/api/api-error';
import type { ApiClient } from '@/lib/api/client';
import type * as MeModule from '@/lib/auth/me';
import { WordsProvider } from '@/words/words';
import { createFeeReceiptApi } from './fee-receipt-api';
import { FeeReceiptScreen } from './fee-receipt-screen';
import type { ReceiptSettings } from './types';

const api = vi.hoisted(() => ({ get: vi.fn(), save: vi.fn(), preview: vi.fn() }));
vi.mock('./fee-receipt-api', async (original) => ({ ...(await original<object>()), feeReceiptApi: api }));

const institutions = vi.hoisted(() => vi.fn());
vi.mock('../institutions/institutions-api', () => ({ schoolInstitutionsApi: { list: institutions } }));

vi.mock('@/lib/auth/me', async (original) => ({
  ...(await original<typeof MeModule>()),
  useMe: () => ({ data: { session: { activeContext: { roleCode: 3, societyId: 's1' } } } }),
}));

const logoUrl = 'https://files.school.test/logo.png';

function settings(overrides: Partial<ReceiptSettings> = {}): ReceiptSettings {
  return {
    version: 2,
    showLogo: true,
    showAddress: true,
    address: null,
    showPhone: true,
    phone: '+91 90000 00000',
    profile: { address: '12 Temple Road', phone: '080 2222 3333', logoUrl, logoPrintable: true },
    ...overrides,
  };
}
/** What is sent for {@link settings} when nothing is touched. */
const UNCHANGED = {
  showLogo: true,
  showAddress: true,
  address: null,
  showPhone: true,
  phone: '+91 90000 00000',
};

const refused = (status: number, code: string, field?: string) =>
  new ApiError(status, code, 'refused', 'req-1', field ? [{ field, code, message: 'refused' }] : []);

/** With `staleTime`, what was read stays fresh a while, as it does in the app. */
const newQueryClient = (staleTime = 0) =>
  new QueryClient({ defaultOptions: { queries: { retry: false, staleTime } } });

function show(queryClient = newQueryClient()) {
  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <WordsProvider>
          <FeeReceiptScreen />
        </WordsProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

const address = () => screen.getByLabelText<HTMLTextAreaElement>('Address on the receipt');
const phone = () => screen.getByLabelText<HTMLInputElement>('Phone on the receipt');
const toggle = (name: string) => screen.getByRole('switch', { name });
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const opened = () => screen.findByRole('button', { name: 'Save' });
const banner = () =>
  waitFor(() => {
    const said = screen.getAllByRole('alert').filter((alert) => alert.textContent);
    expect(said).toHaveLength(1);
    return said[0]!;
  });

const made = vi.fn(() => 'blob:sample');
const revoked = vi.fn();

beforeEach(() => {
  vi.resetAllMocks();
  made.mockReturnValue('blob:sample');
  URL.createObjectURL = made;
  URL.revokeObjectURL = revoked;
  window.sessionStorage.clear();
  institutions.mockResolvedValue([
    { id: 'i1', name: 'Sri Vidya High School', code: 'SVHS', place: null, boardCode: null, logoUrl: null },
  ]);
  api.get.mockResolvedValue(settings());
});

describe('the calls', () => {
  it('reads, saves with the version, and fetches the sample as a file', async () => {
    const data = vi.fn().mockResolvedValue(null);
    const file = vi.fn().mockResolvedValue(null);
    const calls = createFeeReceiptApi({ data, file } as unknown as ApiClient);

    await calls.get('i1');
    await calls.save('i1', UNCHANGED, 2);
    await calls.preview('i1', UNCHANGED);

    expect(data.mock.calls).toEqual([
      ['institutions/i1/fee-receipt'],
      ['institutions/i1/fee-receipt', { method: 'PUT', body: { ...UNCHANGED, version: 2 } }],
    ]);
    expect(file.mock.calls).toEqual([
      ['institutions/i1/fee-receipt/preview', { method: 'POST', body: UNCHANGED }],
    ]);
  });
});

describe('the form', () => {
  it('shows the profile’s line where the school has none of its own', async () => {
    show();
    await opened();
    expect(api.get).toHaveBeenCalledWith('i1');
    expect(address().value).toBe('12 Temple Road');
    expect(phone().value).toBe('+91 90000 00000');
    expect(toggle('School logo')).toBeChecked();
    expect(toggle('School logo')).toHaveAccessibleDescription('From the school profile');
    expect(document.querySelector(`img[src="${logoUrl}"]`)).not.toBeNull();
    expect(screen.getByText("Empty uses the profile's address.")).toBeInTheDocument();
  });

  it.each([
    [{ logoUrl: null, logoPrintable: false }, /has no logo/],
    [{ logoUrl, logoPrintable: false }, /can't print this logo/],
  ])('says why a logo cannot be printed', async (logo, sentence) => {
    api.get.mockResolvedValue(settings({ profile: { address: null, phone: null, ...logo } }));
    show();
    await opened();
    expect(screen.getByText(sentence)).toBeInTheDocument();
    expect(screen.getAllByText('None in the profile. Type one here.')).toHaveLength(2);
  });

  it('saves a line that is the profile’s, or empty, as following the profile', async () => {
    api.save.mockResolvedValue(settings({ version: 3, phone: null }));
    show();
    await opened();
    await userEvent.clear(phone());
    await press('Save');
    expect(api.save).toHaveBeenCalledWith('i1', { ...UNCHANGED, phone: null }, 2);
    expect(await screen.findByText(/New receipts will follow this choice/)).toBeInTheDocument();
    // The answer is what the form then shows.
    await waitFor(() => expect(phone().value).toBe('080 2222 3333'));
  });

  it('keeps what was saved against a read that was already on its way', async () => {
    const client = newQueryClient();
    api.save.mockResolvedValue(settings({ version: 3, phone: null }));
    show(client);
    await opened();
    let arrive: (stored: ReturnType<typeof settings>) => void = () => {};
    api.get.mockReturnValueOnce(new Promise((resolve) => (arrive = resolve)));
    void client.invalidateQueries({ queryKey: ['school', 'fee-receipt', 'i1'] });

    await userEvent.clear(phone());
    await press('Save');
    await screen.findByText(/New receipts will follow this choice/);
    await act(async () => arrive(settings()));

    expect(client.getQueryData(['school', 'fee-receipt', 'i1'])).toMatchObject({ version: 3 });
  });

  it('keeps what was saved for a line that is switched off, whatever was typed into it', async () => {
    api.get.mockResolvedValue(settings({ address: 'Gate 2' }));
    api.save.mockResolvedValue(settings({ version: 3, showAddress: false, showPhone: false }));
    show();
    await opened();
    await userEvent.type(address(), ', Mysuru');
    await userEvent.clear(phone());
    await userEvent.type(phone(), '111');
    await userEvent.click(toggle('Address'));
    await userEvent.click(toggle('Phone number'));
    expect(screen.queryByLabelText('Address on the receipt')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Phone on the receipt')).not.toBeInTheDocument();
    await press('Save');
    expect(api.save).toHaveBeenCalledWith(
      'i1',
      { ...UNCHANGED, showAddress: false, address: 'Gate 2', showPhone: false },
      2,
    );
  });

  it('says a refusal of a line that is switched off above the buttons', async () => {
    api.save.mockRejectedValue(refused(400, 'INVALID_FORMAT', 'phone'));
    show();
    await opened();
    await userEvent.click(toggle('Phone number'));
    await press('Save');
    // There is no field to say it under.
    expect(await banner()).toHaveTextContent('INVALID_FORMAT');
  });

  it('starts from a read made since the page opened, not from the copy of an earlier visit', async () => {
    const queryClient = newQueryClient(30_000);
    const { unmount } = show(queryClient);
    await opened();
    unmount();
    let answer = (_: ReceiptSettings) => {};
    api.get.mockReturnValue(new Promise((resolve) => (answer = resolve)));

    show(queryClient);

    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
    answer(settings({ version: 3, address: 'Newer address' }));
    await opened();
    expect(address().value).toBe('Newer address');
  });

  it('shows nothing of another Institution when this one’s cannot be read', async () => {
    const school = (id: string, name: string) => ({
      id,
      name,
      code: id,
      place: null,
      boardCode: null,
      logoUrl: null,
    });
    institutions.mockResolvedValue([school('i1', 'High School'), school('i2', 'College')]);
    api.get.mockImplementation((id: string) =>
      id === 'i1' ? Promise.resolve(settings()) : Promise.reject(refused(503, 'SERVICE_UNAVAILABLE')),
    );
    show();
    await opened();
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Institution' }), 'i2');
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
  });

  it('does not send a number a receipt cannot print', async () => {
    show();
    await opened();
    await userEvent.clear(phone());
    await userEvent.type(phone(), '12ab');
    await press('Save');
    await press('Preview receipt');
    expect(screen.getByText(/Use 6 to 20 digits/)).toBeInTheDocument();
    expect(api.save).not.toHaveBeenCalled();
    expect(api.preview).not.toHaveBeenCalled();
    await waitFor(() => expect(phone()).toHaveFocus());
  });

  it('says what the server refuses of the address under its field', async () => {
    api.save.mockRejectedValue(refused(400, 'INVALID_VALUE', 'address'));
    show();
    await opened();
    await press('Save');
    expect(await screen.findByText(/can't print some of these characters/)).toBeInTheDocument();
  });

  it('reads what someone else saved on Reload, after their save', async () => {
    api.save.mockRejectedValue(refused(409, 'VERSION_CONFLICT'));
    show();
    await opened();
    await press('Save');
    expect(await banner()).toHaveTextContent('Someone else changed this.');
    api.get.mockResolvedValue(settings({ version: 3, address: 'Their address' }));
    await press('Reload');
    await waitFor(() => expect(address().value).toBe('Their address'));
    expect(screen.queryByText(/Someone else changed this/)).not.toBeInTheDocument();
    expect(toggle('School logo')).toHaveFocus();
  });

  it.each([
    ['the answer is lost', ApiError.network(new TypeError('Failed to fetch'))],
    ['the server fails after saving', refused(502, 'BAD_GATEWAY')],
    ['the save before it was stored unanswered', refused(409, 'VERSION_CONFLICT')],
  ])('counts as saved what is found stored when %s', async (_, error) => {
    api.save.mockRejectedValue(error);
    show();
    await opened();
    await userEvent.type(address(), ', Mysuru');
    api.get.mockResolvedValue(settings({ version: 3, address: '12 Temple Road, Mysuru' }));
    await press('Save');
    expect(await screen.findByText('Saved. New receipts will follow this choice.')).toBeInTheDocument();
    expect(address().value).toBe('12 Temple Road, Mysuru');
    api.save.mockResolvedValue(settings({ version: 4, address: '12 Temple Road, Mysuru' }));
    await press('Save');
    expect(api.save).toHaveBeenLastCalledWith('i1', expect.anything(), 3);
  });

  it.each([
    ['nothing was stored', settings()],
    ['someone else saved something else', settings({ version: 3, address: 'Their address' })],
  ])('keeps what was typed, and says why, when the answer is lost and %s', async (_, stored) => {
    api.save.mockRejectedValue(ApiError.network(new TypeError('Failed to fetch')));
    show();
    await opened();
    await userEvent.type(address(), ', Mysuru');
    api.get.mockResolvedValue(stored);
    await press('Save');
    expect(await banner()).toHaveTextContent("Can't reach the server.");
    expect(api.get).toHaveBeenCalledTimes(2);
    expect(address().value).toBe('12 Temple Road, Mysuru');
    await press('Save');
    expect(api.save).toHaveBeenLastCalledWith('i1', expect.anything(), 2);
  });

  it('keeps what was typed when Reload cannot read', async () => {
    api.save.mockRejectedValue(refused(409, 'VERSION_CONFLICT'));
    show();
    await opened();
    await userEvent.type(address(), ', Mysuru');
    await press('Save');
    await banner();
    api.get.mockRejectedValue(refused(503, 'SERVICE_UNAVAILABLE'));
    await press('Reload');
    // Read on opening, after the refused save, and on Reload.
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(3));
    expect(address().value).toBe('12 Temple Road, Mysuru');
    expect(screen.getByText(/Someone else changed this/)).toBeInTheDocument();
    // What is on screen is from the earlier read, and says so.
    expect(screen.getByText(/Could not refresh/)).toBeInTheDocument();
  });

  it('says an Institution the person no longer reaches was not found', async () => {
    api.get.mockRejectedValue(refused(404, 'NOT_FOUND'));
    show();
    expect(await banner()).toHaveTextContent('This Institution could not be found.');
  });
});

describe('the preview', () => {
  const sample = new Blob(['%PDF'], { type: 'application/pdf' });

  const links = (dialog: HTMLElement) => ({
    open: within(dialog).getByRole('link', { name: 'Open in a new tab' }),
    download: within(dialog).getByRole('link', { name: 'Download' }),
  });

  it('offers the sample of what is on the screen, saved or not, and lets its address go', async () => {
    api.preview.mockResolvedValue(sample);
    show();
    await opened();
    await userEvent.click(toggle('School logo'));
    await press('Preview receipt');
    expect(api.preview).toHaveBeenCalledWith('i1', { ...UNCHANGED, showLogo: false });
    const dialog = await screen.findByRole('dialog', { name: 'Receipt preview' });
    expect(dialog).toHaveTextContent('A sample student and payment. No receipt is made.');
    const { open, download } = links(dialog);
    expect(open).toHaveAttribute('href', 'blob:sample');
    expect(open).toHaveAttribute('target', '_blank');
    expect(download).toHaveAttribute('href', 'blob:sample');
    expect(download).toHaveAttribute('download', 'fee-receipt-preview.pdf');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(revoked).toHaveBeenCalledTimes(made.mock.calls.length);
    expect(api.save).not.toHaveBeenCalled();
  });

  it('opens it as a PDF and nothing else, whatever the answer called it', async () => {
    api.preview.mockResolvedValue(new Blob(['<script></script>'], { type: 'text/html' }));
    show();
    await opened();
    await press('Preview receipt');
    await screen.findByRole('dialog', { name: 'Receipt preview' });
    expect(made).toHaveBeenCalled();
    for (const [file] of made.mock.calls as unknown as [Blob][]) expect(file.type).toBe('application/pdf');
  });

  it('says why there is none', async () => {
    api.preview.mockRejectedValue(refused(503, 'SERVICE_UNAVAILABLE'));
    show();
    await opened();
    await press('Preview receipt');
    expect(await banner()).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
