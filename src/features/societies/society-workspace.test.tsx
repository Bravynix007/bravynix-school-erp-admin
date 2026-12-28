import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type * as SocietiesApiModule from './societies-api';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/api-error';
import { renderScreen } from '@/test/render';
import type * as BlocksApiModule from '@/features/blocks/blocks-api';
import type * as UploadFileModule from '@/lib/files/upload-file';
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
  reactivate: vi.fn(),
  addOwner: vi.fn(),
  removeOwner: vi.fn(),
  setLogo: vi.fn(),
}));
vi.mock('./societies-api', async (original) => ({
  ...(await original<typeof SocietiesApiModule>()),
  societiesApi: api,
}));

const upload = vi.hoisted(() => vi.fn());
vi.mock('@/lib/files/upload-file', async (original) => ({
  ...(await original<typeof UploadFileModule>()),
  uploadFile: upload,
}));

const blocks = vi.hoisted(() => ({ list: vi.fn(), block: vi.fn(), unblock: vi.fn() }));
vi.mock('@/features/blocks/blocks-api', async (original) => ({
  ...(await original<typeof BlocksApiModule>()),
  blocksApi: blocks,
}));

beforeEach(() => {
  for (const fn of [...Object.values(api), ...Object.values(blocks), upload]) fn.mockReset();
  blocks.list.mockResolvedValue({ items: [], meta: { page: 1, limit: 100, totalItems: 0, totalPages: 1 } });
  replace.mockReset();
  push.mockReset();
  id = 's1';
  window.history.replaceState(null, '', '/societies/workspace/?id=s1');
});

const highSchool = (blockedSections: ('staff' | 'students')[], status = 1) => ({
  id: 'i1',
  code: 'SVHS',
  name: 'Sri Vidya High School',
  status,
  blockedSections,
  activeStudents: 200,
  activeStaff: 14,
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
    expect(container.querySelector('h1')!.parentElement!.parentElement!.querySelector('img')).toHaveAttribute(
      'src',
      'https://cdn.example/sves.png',
    );
    unmount();
    api.get.mockResolvedValue(society());
    const again = renderScreen(<SocietyWorkspace />);
    await screen.findByRole('heading', { name: 'Sri Vidya Educational Society', level: 1 });
    expect(
      again.container.querySelector('h1')!.parentElement!.parentElement!.querySelector('img'),
    ).toBeNull();
  });

  it('shows the students and staff of the Society, and of each Institution', async () => {
    api.get.mockResolvedValue(
      society({
        activeStudents: 1240,
        activeStaff: 62,
        institutions: [
          { ...highSchool([]), activeStudents: 1100, activeStaff: 50 },
          {
            ...highSchool([]),
            id: 'i2',
            code: 'SVPS',
            name: 'Sri Vidya Primary',
            activeStudents: 140,
            activeStaff: 12,
          },
        ],
      }),
    );
    renderScreen(<SocietyWorkspace />);
    await screen.findByRole('heading', { level: 1 });
    expect(screen.getByText('Active students').nextElementSibling).toHaveTextContent(/^1,240$/);
    expect(screen.getByText('Active staff').nextElementSibling).toHaveTextContent(/^62$/);

    await userEvent.click(screen.getByRole('tab', { name: /Institutions/ }));
    for (const figure of ['1,100', '50', '140', '12']) {
      expect(screen.getAllByText(figure).length).toBeGreaterThan(0);
    }
  });

  it('says the totals leave out a deactivated Institution', async () => {
    api.get.mockResolvedValue(
      society({ institutions: [highSchool([], 0)], activeStudents: 0, activeStaff: 0 }),
    );
    renderScreen(<SocietyWorkspace />);
    await screen.findByRole('heading', { level: 1 });
    expect(screen.getByText('Active students').nextElementSibling).toHaveTextContent(
      '0, not counting deactivated Institutions',
    );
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
    expect(within(dialog).getByText(/parents can no longer see their children/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Deactivate Society' }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/societies'));
    expect(api.deactivate).toHaveBeenCalledWith('s1');
  });

  it('reactivates a deactivated Society after a confirmation, then offers its actions again', async () => {
    api.get.mockResolvedValueOnce(society({ status: 0, owners: [] })).mockResolvedValue(society());
    api.reactivate.mockResolvedValue({ id: 's1', status: 1 });
    renderScreen(<SocietyWorkspace />);
    await userEvent.click(await screen.findByRole('button', { name: 'Reactivate' }));
    expect(screen.queryByRole('button', { name: 'Deactivate' })).not.toBeInTheDocument();
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/can sign in to it again/)).toBeInTheDocument();
    expect(within(dialog).getByText(/parents see their children there again/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reactivate Society' }));
    expect(await screen.findByRole('button', { name: 'Deactivate' })).toBeInTheDocument();
    expect(api.reactivate).toHaveBeenCalledWith('s1');
    expect(await screen.findByText('Sri Vidya Educational Society reactivated')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByText(/This Society is deactivated/)).not.toBeInTheDocument();
    // The button that opened the dialog is gone, so focus lands on what replaced it.
    await waitFor(() => expect(screen.getByRole('group', { name: 'Society actions' })).toHaveFocus());
  });

  it('says a Society is already active when another operator reactivated it, and reloads', async () => {
    api.get.mockResolvedValueOnce(society({ status: 0 })).mockResolvedValue(society());
    api.reactivate.mockRejectedValue(new ApiError(409, 'INVALID_STATE', 'x', 'req-4'));
    renderScreen(<SocietyWorkspace />);
    await userEvent.click(await screen.findByRole('button', { name: 'Reactivate' }));
    const dialog = screen.getByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reactivate Society' }));
    expect(await within(dialog).findByText(/already active/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reload' }));
    expect(await screen.findByRole('button', { name: 'Deactivate' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('forgets a failed reactivation once the confirmation is closed', async () => {
    api.get.mockResolvedValue(society({ status: 0 }));
    api.reactivate.mockRejectedValue(new ApiError(500, 'INTERNAL_ERROR', 'x', 'req-7'));
    renderScreen(<SocietyWorkspace />);
    await userEvent.click(await screen.findByRole('button', { name: 'Reactivate' }));
    const dialog = screen.getByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reactivate Society' }));
    expect(await within(dialog).findByText('INTERNAL_ERROR')).toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await userEvent.click(screen.getByRole('button', { name: 'Reactivate' }));

    expect(within(screen.getByRole('dialog')).queryByText('INTERNAL_ERROR')).not.toBeInTheDocument();
  });

  it('shows what is blocked in the header and beside each Institution', async () => {
    api.get.mockResolvedValue(
      society({
        blockedSections: ['owners'],
        institutions: [highSchool(['staff'])],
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
        institutions: [highSchool(blockedSections, 0)],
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

  it('offers the deletion of a deactivated Society’s data, and no reactivation once it is scheduled', async () => {
    api.get.mockResolvedValue(society({ status: 0 }));
    const { unmount } = renderScreen(<SocietyWorkspace />);
    expect(await screen.findByRole('button', { name: 'Schedule deletion' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reactivate' })).toBeInTheDocument();
    unmount();

    api.get.mockResolvedValue(society({ status: 0, deletionStatus: 1 }));
    renderScreen(<SocietyWorkspace />);
    expect(await screen.findByRole('region', { name: 'Deletion' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reactivate' })).not.toBeInTheDocument();
    expect(screen.queryByText(/This Society is deactivated/)).not.toBeInTheDocument();
  });

  it('shows only what is left of a deleted Society, with nothing to do', async () => {
    api.get.mockResolvedValue(
      society({ status: 0, deletionStatus: 3, deletedAt: '2027-01-23T21:05:00.000Z' }),
    );
    renderScreen(<SocietyWorkspace />);
    expect(
      await screen.findByRole('heading', { name: 'Sri Vidya Educational Society', level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getByText('Deleted')).toBeInTheDocument();
    expect(screen.getByText(/was deleted on 24-01-2027 02:35/)).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Schools' })).toHaveTextContent('Sri Vidya High School SVHS');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Edit' })).not.toBeInTheDocument();
  });

  it('offers no deletion while a Society is active', async () => {
    api.get.mockResolvedValue(society());
    renderScreen(<SocietyWorkspace />);
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('region', { name: 'Deletion' })).not.toBeInTheDocument();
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
  describe('logo (PLT-48)', () => {
    const logoUrl = 'https://cdn.test/public/s1/_society/1/f9';
    const picture = new File(['png'], 'crest.png', { type: 'image/png' });
    const logoInput = () => screen.getByLabelText<HTMLInputElement>('Logo picture');

    it('shows the initials and offers an upload when the Society has no logo', async () => {
      api.get.mockResolvedValue(society());
      renderScreen(<SocietyWorkspace />);
      expect(await screen.findByText(/No logo yet/)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Upload logo' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Remove logo' })).not.toBeInTheDocument();
      expect(logoInput()).toHaveAttribute('accept', 'image/jpeg,image/png,image/webp');
    });

    it('uploads the picture for this Society, sets it as the logo and shows it', async () => {
      api.get.mockResolvedValueOnce(society()).mockResolvedValue(society({ logoFileId: 'f9', logoUrl }));
      upload.mockResolvedValue({ id: 'f9', url: logoUrl });
      api.setLogo.mockResolvedValue(society({ logoFileId: 'f9', logoUrl }));
      renderScreen(<SocietyWorkspace />);
      await screen.findByRole('button', { name: 'Upload logo' });

      await userEvent.upload(logoInput(), picture);

      expect(upload).toHaveBeenCalledWith({ purpose: 1, societyId: 's1' }, picture);
      await waitFor(() => expect(api.setLogo).toHaveBeenCalledWith('s1', 'f9'));
      expect(await screen.findByText('Logo saved')).toBeInTheDocument();
      expect(await screen.findByRole('button', { name: 'Replace logo' })).toBeInTheDocument();
      expect(document.querySelector(`img[src="${logoUrl}"]`)).not.toBeNull();
    });

    it('removes the logo with null', async () => {
      api.get.mockResolvedValueOnce(society({ logoFileId: 'f9', logoUrl })).mockResolvedValue(society());
      api.setLogo.mockResolvedValue(society());
      renderScreen(<SocietyWorkspace />);
      await userEvent.click(await screen.findByRole('button', { name: 'Remove logo' }));
      expect(api.setLogo).toHaveBeenCalledWith('s1', null);
      expect(upload).not.toHaveBeenCalled();
      expect(await screen.findByText('Logo removed')).toBeInTheDocument();
      expect(await screen.findByRole('button', { name: 'Upload logo' })).toBeInTheDocument();
    });

    it('shows why an upload was refused, keeps the old logo, and lets the same picture be tried again', async () => {
      api.get.mockResolvedValue(society());
      upload
        .mockRejectedValueOnce(new ApiError(413, 'FILE_TOO_LARGE', 'too large', 'req-9'))
        .mockResolvedValue({ id: 'f9', url: logoUrl });
      api.setLogo.mockResolvedValue(society({ logoFileId: 'f9', logoUrl }));
      renderScreen(<SocietyWorkspace />);
      await screen.findByRole('button', { name: 'Upload logo' });

      await userEvent.upload(logoInput(), picture);
      expect(
        await screen.findByText('This file is larger than 5 MB. Choose a smaller one.'),
      ).toBeInTheDocument();
      expect(screen.getByText('FILE_TOO_LARGE')).toBeInTheDocument();
      expect(api.setLogo).not.toHaveBeenCalled();
      expect(logoInput().value).toBe('');

      await userEvent.upload(logoInput(), picture);
      await waitFor(() => expect(api.setLogo).toHaveBeenCalledWith('s1', 'f9'));
      expect(upload).toHaveBeenCalledTimes(2);
    });

    it('marks the upload busy while it runs and sends one picture at a time', async () => {
      api.get.mockResolvedValue(society());
      let finish: (value: unknown) => void = () => undefined;
      upload.mockReturnValue(new Promise((resolve) => (finish = resolve)));
      api.setLogo.mockResolvedValue(society({ logoFileId: 'f9', logoUrl }));
      renderScreen(<SocietyWorkspace />);
      await screen.findByRole('button', { name: 'Upload logo' });

      await userEvent.upload(logoInput(), picture);
      const button = screen.getByRole('button', { name: 'Upload logo' });
      await waitFor(() => expect(button).toHaveAttribute('aria-busy', 'true'));
      await userEvent.upload(logoInput(), picture);
      expect(upload).toHaveBeenCalledTimes(1);

      await act(async () => finish({ id: 'f9', url: logoUrl }));
      await waitFor(() => expect(api.setLogo).toHaveBeenCalledTimes(1));
    });

    it('shows a deactivated Society’s logo without letting it change', async () => {
      api.get.mockResolvedValue(society({ status: 0, logoFileId: 'f9', logoUrl }));
      renderScreen(<SocietyWorkspace />);
      expect(await screen.findByText(/Shown in the app/)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Replace logo' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Remove logo' })).not.toBeInTheDocument();
      expect(screen.queryByLabelText('Logo picture')).not.toBeInTheDocument();
    });
  });
});
