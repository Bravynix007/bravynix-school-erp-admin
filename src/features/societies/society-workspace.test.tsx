import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type * as SocietiesApiModule from './societies-api';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/api-error';
import { renderScreen } from '@/test/render';
import type * as BlocksApiModule from '@/features/blocks/blocks-api';
import { block } from '@/test/blocks';
import { society } from '@/test/societies';
import { SocietyWorkspace } from './society-workspace';

const replace = vi.fn();
const push = vi.fn();
let id: string | null = 's1';
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, push }),
  useSearchParams: () => ({
    get: (key: string) => (key === 'id' ? id : new URLSearchParams(window.location.search).get(key)),
  }),
}));

const api = vi.hoisted(() => ({
  get: vi.fn(),
  deactivate: vi.fn(),
  addOwner: vi.fn(),
  removeOwner: vi.fn(),
}));
vi.mock('./societies-api', async (original) => ({
  ...(await original<typeof SocietiesApiModule>()),
  societiesApi: api,
}));

const blocks = vi.hoisted(() => ({ list: vi.fn(), block: vi.fn(), unblock: vi.fn() }));
vi.mock('@/features/blocks/blocks-api', async (original) => ({
  ...(await original<typeof BlocksApiModule>()),
  blocksApi: blocks,
}));

beforeEach(() => {
  for (const fn of [...Object.values(api), ...Object.values(blocks)]) fn.mockReset();
  blocks.list.mockResolvedValue({ items: [], meta: { page: 1, limit: 100, totalItems: 0, totalPages: 1 } });
  replace.mockReset();
  push.mockReset();
  id = 's1';
  window.history.replaceState(null, '', '/societies/workspace/?id=s1');
});

describe('SocietyWorkspace', () => {
  it('shows the profile, the stamps and the actions of an active Society', async () => {
    api.get.mockResolvedValue(society());
    renderScreen(<SocietyWorkspace />);
    expect(
      await screen.findByRole('heading', { name: 'Sri Vidya Educational Society', level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getByText('office@svs.example.org')).toBeInTheDocument();
    expect(screen.getByText('+91 9876543210')).toBeInTheDocument();
    expect(screen.getByText(/Founded 01-06-1998/)).toBeInTheDocument();
    expect(screen.getByText(/Added by A. Rao/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Deactivate' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Add Institution' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Edit' })).toHaveAttribute('href', '/societies/edit?id=s1');
  });

  it('shows the Society’s logo in the header, and its initials when it has none', async () => {
    api.get.mockResolvedValue(society({ logoUrl: 'https://cdn.example/sves.png' }));
    const { container, unmount } = renderScreen(<SocietyWorkspace />);
    await screen.findByRole('heading', { name: 'Sri Vidya Educational Society', level: 1 });
    expect(container.querySelector('h1')!.parentElement!.querySelector('img')).toHaveAttribute(
      'src',
      'https://cdn.example/sves.png',
    );
    unmount();
    api.get.mockResolvedValue(society());
    const again = renderScreen(<SocietyWorkspace />);
    await screen.findByRole('heading', { name: 'Sri Vidya Educational Society', level: 1 });
    expect(again.container.querySelector('h1')!.parentElement!.querySelector('img')).toBeNull();
  });

  it('lists the Owners with a seat count and the Institutions on their own tabs', async () => {
    api.get.mockResolvedValue(society());
    renderScreen(<SocietyWorkspace />);
    await screen.findByRole('heading', { level: 1 });
    await userEvent.click(screen.getByRole('tab', { name: /Owners/ }));
    expect(screen.getByText('Asha Rao')).toBeInTheDocument();
    expect(screen.getByText('1 of 3 Owners')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: /Institutions/ }));
    expect(screen.getByText('Sri Vidya High School')).toBeInTheDocument();
  });

  it('opens an Institution’s workspace from the Institutions tab', async () => {
    api.get.mockResolvedValue(society());
    renderScreen(<SocietyWorkspace />);
    await screen.findByRole('heading', { level: 1 });
    await userEvent.click(screen.getByRole('tab', { name: /Institutions/ }));
    await userEvent.click(screen.getByRole('button', { name: /Sri Vidya High School/ }));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/institutions/workspace?id=i1'));
  });

  it('keeps the open tab in the URL, and opens it again from a shared link', async () => {
    api.get.mockResolvedValue(society());
    const first = renderScreen(<SocietyWorkspace />);
    await screen.findByRole('heading', { level: 1 });
    await userEvent.click(screen.getByRole('tab', { name: /Owners/ }));
    expect(window.location.search).toBe('?id=s1&tab=owners');
    await userEvent.click(screen.getByRole('tab', { name: 'Overview' }));
    expect(window.location.search).toBe('?id=s1');
    first.unmount();

    window.history.replaceState(null, '', '/societies/workspace/?id=s1&tab=institutions');
    renderScreen(<SocietyWorkspace />);
    expect(await screen.findByText('Sri Vidya High School')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Institutions/ })).toHaveAttribute('aria-selected', 'true');
  });

  it('ignores a tab name it does not know', async () => {
    window.history.replaceState(null, '', '/societies/workspace/?id=s1&tab=nonsense');
    api.get.mockResolvedValue(society());
    renderScreen(<SocietyWorkspace />);
    await screen.findByRole('heading', { level: 1 });
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');
  });

  it('shows the error inside the confirmation when the API refuses, and keeps the Society', async () => {
    api.get.mockResolvedValue(society());
    api.deactivate.mockRejectedValue(new ApiError(409, 'INVALID_STATE', 'x', 'req-3'));
    renderScreen(<SocietyWorkspace />);
    await userEvent.click(await screen.findByRole('button', { name: 'Deactivate' }));
    const dialog = screen.getByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Deactivate Society' }));
    expect(await within(dialog).findByText('INVALID_STATE')).toBeInTheDocument();
    // The copy says "Reload", so the dialog offers it.
    expect(within(dialog).getByRole('button', { name: 'Reload' })).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  it('deactivates after a confirmation that says what happens, then returns to the list', async () => {
    api.get.mockResolvedValue(society());
    api.deactivate.mockResolvedValue({ id: 's1', status: 0 });
    renderScreen(<SocietyWorkspace />);
    await userEvent.click(await screen.findByRole('button', { name: 'Deactivate' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/signed out/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Deactivate Society' }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/societies'));
    expect(api.deactivate).toHaveBeenCalledWith('s1');
  });

  it('shows what is blocked in the header and beside each Institution', async () => {
    api.get.mockResolvedValue(
      society({
        blockedSections: ['owners'],
        institutions: [
          { id: 'i1', code: 'SVHS', name: 'Sri Vidya High School', status: 1, blockedSections: ['staff'] },
        ],
      }),
    );
    renderScreen(<SocietyWorkspace />);
    await screen.findByRole('heading', { level: 1 });
    expect(screen.getByText('Owners blocked')).toBeInTheDocument();
    expect(screen.queryByText('Staff blocked')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: /Institutions/ }));
    expect(screen.getByText('Staff blocked')).toBeInTheDocument();
  });

  it('keeps focus on the Access tab when lifting a block removes the button on a deactivated Society', async () => {
    api.get
      .mockResolvedValueOnce(society({ status: 0, blockedSections: ['owners'] }))
      .mockResolvedValue(society({ status: 0 }));
    blocks.list.mockResolvedValue({
      items: [block({ section: 'owners', institutionId: null })],
      meta: { page: 1, limit: 100, totalItems: 1, totalPages: 1 },
    });
    blocks.unblock.mockResolvedValue({ id: 'b1', status: 0 });
    renderScreen(<SocietyWorkspace />);
    await screen.findByRole('heading', { level: 1 });
    await userEvent.click(screen.getByRole('tab', { name: 'Access' }));
    await userEvent.click(
      await screen.findByRole('button', { name: 'Unblock Owners of Sri Vidya Educational Society' }),
    );
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Unblock Owners' }),
    );
    await waitFor(() => expect(screen.getByRole('group', { name: 'Access' })).toHaveFocus());
    expect(screen.queryByRole('button', { name: /Owners of Sri Vidya/ })).not.toBeInTheDocument();
  });

  it('keeps focus on the Access tab when lifting a block removes an Institution’s button', async () => {
    const deactivated = (blockedSections: ('staff' | 'students')[]) =>
      society({
        institutions: [{ id: 'i1', code: 'SVHS', name: 'Sri Vidya High School', status: 0, blockedSections }],
      });
    api.get.mockResolvedValueOnce(deactivated(['staff'])).mockResolvedValue(deactivated([]));
    blocks.list.mockResolvedValue({
      items: [block()],
      meta: { page: 1, limit: 100, totalItems: 1, totalPages: 1 },
    });
    blocks.unblock.mockResolvedValue({ id: 'b1', status: 0 });
    renderScreen(<SocietyWorkspace />);
    await screen.findByRole('heading', { level: 1 });
    await userEvent.click(screen.getByRole('tab', { name: 'Access' }));
    await userEvent.click(
      await screen.findByRole('button', { name: 'Unblock staff of Sri Vidya High School' }),
    );
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Unblock staff' }),
    );
    await waitFor(() => expect(screen.getByRole('group', { name: 'Access' })).toHaveFocus());
  });

  it('shows a deactivated Society without actions', async () => {
    api.get.mockResolvedValue(society({ status: 0 }));
    renderScreen(<SocietyWorkspace />);
    expect(await screen.findByText(/This Society is deactivated/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Deactivate' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Edit' })).not.toBeInTheDocument();
  });

  it('says the record is gone for a 404 and for a link without an ID', async () => {
    api.get.mockRejectedValue(new ApiError(404, 'NOT_FOUND', 'x', 'r'));
    const view = renderScreen(<SocietyWorkspace />);
    expect(await screen.findByText(/no longer exists/)).toBeInTheDocument();
    view.unmount();
    id = null;
    renderScreen(<SocietyWorkspace />);
    expect(screen.getByText(/no longer exists/)).toBeInTheDocument();
  });

  it('adds an Owner from the Owners tab and shows the seat limit when the API refuses', async () => {
    api.get.mockResolvedValue(society());
    api.addOwner.mockRejectedValueOnce(new ApiError(409, 'SEAT_LIMIT_REACHED', 'x', 'req-5'));
    renderScreen(<SocietyWorkspace />);
    await screen.findByRole('heading', { level: 1 });
    await userEvent.click(screen.getByRole('tab', { name: /Owners/ }));
    await userEvent.click(screen.getAllByRole('button', { name: 'Add an Owner' })[0]!);
    const dialog = screen.getByRole('dialog', { name: 'Add Owner' });
    await userEvent.type(within(dialog).getByLabelText(/Email/), 'Meena@Example.org');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add Owner' }));
    expect(
      await within(dialog).findByText('This Society already has 3 Owners. Remove one first.'),
    ).toBeInTheDocument();
    expect(api.addOwner).toHaveBeenCalledWith('s1', { email: 'meena@example.org' });
  });

  it('removes an Owner after a confirmation, and explains the last-Owner rule', async () => {
    api.get.mockResolvedValue(society());
    api.removeOwner.mockRejectedValue(new ApiError(409, 'LAST_OWNER', 'x', 'req-6'));
    renderScreen(<SocietyWorkspace />);
    await screen.findByRole('heading', { level: 1 });
    await userEvent.click(screen.getByRole('tab', { name: /Owners/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Remove Asha Rao' }));
    const dialog = screen.getByRole('dialog', { name: /Remove Asha Rao as Owner/ });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Remove Owner' }));
    expect(api.removeOwner).toHaveBeenCalledWith('s1', 'o1');
    expect(await within(dialog).findByText(/must keep at least one Owner/)).toBeInTheDocument();
  });

  it('moves focus to the Owners group once the removed Owner’s own button is gone', async () => {
    api.get.mockResolvedValue(society());
    api.removeOwner.mockResolvedValue({ id: 'o1', status: 0 });
    renderScreen(<SocietyWorkspace />);
    await screen.findByRole('heading', { level: 1 });
    await userEvent.click(screen.getByRole('tab', { name: /Owners/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Remove Asha Rao' }));
    const dialog = screen.getByRole('dialog', { name: /Remove Asha Rao as Owner/ });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Remove Owner' }));
    await waitFor(() => expect(screen.getByRole('group', { name: 'Owners' })).toHaveFocus());
  });

  it('sends a removal once when the button is clicked twice before the dialog shows it is busy', async () => {
    api.get.mockResolvedValue(society());
    api.removeOwner.mockImplementation(() => new Promise(() => {}));
    renderScreen(<SocietyWorkspace />);
    await screen.findByRole('heading', { level: 1 });
    await userEvent.click(screen.getByRole('tab', { name: /Owners/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Remove Asha Rao' }));
    const confirm = within(screen.getByRole('dialog', { name: /Remove Asha Rao as Owner/ })).getByRole(
      'button',
      {
        name: 'Remove Owner',
      },
    );
    act(() => {
      confirm.click();
      confirm.click();
    });
    await waitFor(() => expect(api.removeOwner).toHaveBeenCalledTimes(1));
  });

  it('offers no Owner changes on a deactivated Society', async () => {
    api.get.mockResolvedValue(society({ status: 0 }));
    renderScreen(<SocietyWorkspace />);
    await screen.findByRole('heading', { level: 1 });
    await userEvent.click(screen.getByRole('tab', { name: /Owners/ }));
    expect(screen.queryByRole('button', { name: 'Add an Owner' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove Asha Rao' })).not.toBeInTheDocument();
  });

  it('treats an empty ?id= as no ID, and does not fetch the list as if it were one Society', () => {
    id = '';
    renderScreen(<SocietyWorkspace />);
    expect(screen.getByText(/no longer exists/)).toBeInTheDocument();
    expect(api.get).not.toHaveBeenCalled();
  });
});
