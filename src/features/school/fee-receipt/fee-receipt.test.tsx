import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

function show() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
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

/** Whether the browser has a PDF viewer of its own. */
const viewer = (has: boolean) =>
  Object.defineProperty(navigator, 'pdfViewerEnabled', { configurable: true, value: has });
afterEach(() => Reflect.deleteProperty(navigator, 'pdfViewerEnabled'));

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

  it('keeps what was saved for a line that is switched off', async () => {
    api.save.mockResolvedValue(settings({ version: 3, showPhone: false }));
    show();
    await opened();
    await userEvent.clear(phone());
    await userEvent.type(phone(), '111');
    await userEvent.click(toggle('Phone number'));
    expect(screen.queryByLabelText('Phone on the receipt')).not.toBeInTheDocument();
    await press('Save');
    expect(api.save).toHaveBeenCalledWith('i1', { ...UNCHANGED, showPhone: false }, 2);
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
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2));
    expect(address().value).toBe('12 Temple Road, Mysuru');
    expect(screen.getByText(/Someone else changed this/)).toBeInTheDocument();
  });

  it('says an Institution the person no longer reaches was not found', async () => {
    api.get.mockRejectedValue(refused(404, 'NOT_FOUND'));
    show();
    expect(await banner()).toHaveTextContent('This Institution could not be found.');
  });
});

describe('the preview', () => {
  const sample = new Blob(['%PDF'], { type: 'application/pdf' });

  it('shows the sample of what is on the screen, saved or not, and lets its address go', async () => {
    viewer(true);
    api.preview.mockResolvedValue(sample);
    show();
    await opened();
    await userEvent.click(toggle('School logo'));
    await press('Preview receipt');
    expect(api.preview).toHaveBeenCalledWith('i1', { ...UNCHANGED, showLogo: false });
    const dialog = await screen.findByRole('dialog', { name: 'Receipt preview' });
    expect(dialog).toHaveTextContent('A sample student and payment. No receipt is made.');
    expect(within(dialog).getByTitle('Receipt preview')).toHaveAttribute('src', 'blob:sample');
    expect(made).toHaveBeenCalledWith(sample);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(revoked).toHaveBeenCalledWith('blob:sample');
    expect(api.save).not.toHaveBeenCalled();
  });

  it('gives the file to a browser that cannot show it', async () => {
    viewer(false);
    api.preview.mockResolvedValue(sample);
    show();
    await opened();
    await press('Preview receipt');
    const link = await screen.findByRole('link', { name: 'Download' });
    expect(link).toHaveAttribute('href', 'blob:sample');
    expect(link).toHaveAttribute('download', 'fee-receipt-preview.pdf');
    expect(screen.queryByTitle('Receipt preview')).not.toBeInTheDocument();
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
