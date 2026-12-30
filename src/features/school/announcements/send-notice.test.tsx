import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';
import { ApiError } from '@/lib/api/api-error';
import type { ApiClient } from '@/lib/api/client';
import { inEnglish, WordsProvider } from '@/words/words';
import { createAnnouncementsApi } from './announcements-api';
import { NotifyButton } from './notify-button';
import { SendNoticeDialog } from './send-notice-dialog';
import type { Audiences, NotifyTarget } from './types';

const api = vi.hoisted(() => ({ audiences: vi.fn(), send: vi.fn() }));
vi.mock('./announcements-api', async (original) => ({
  ...(await original<object>()),
  announcementsApi: api,
}));
const institutions = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../institutions/institutions-api', () => ({ schoolInstitutionsApi: institutions }));
const classes = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../classes/classes-api', () => ({ classesApi: classes }));
const sections = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('../sections/sections-api', () => ({ sectionsApi: sections }));

const owner: Audiences = {
  audienceTypes: [1, 2, 3, 5, 6],
  allInstitutions: true,
  institutionIds: ['i1', 'i2'],
  sectionIds: [],
};
const admin: Audiences = { ...owner, allInstitutions: false, institutionIds: ['i1'] };
const teacher: Audiences = {
  audienceTypes: [4, 5],
  allInstitutions: false,
  institutionIds: ['i1'],
  sectionIds: ['s1', 's3'],
};

const refused = (status: number, code: string, fields: { field: string; code: string }[] = []) =>
  new ApiError(
    status,
    code,
    'server words',
    'req-1',
    fields.map((one) => ({ ...one, message: `server words for ${one.field}` })),
  );

beforeEach(() => {
  vi.resetAllMocks();
  api.audiences.mockResolvedValue(owner);
  api.send.mockResolvedValue({ id: 'an1', recipientCount: 12 });
  institutions.list.mockResolvedValue([
    { id: 'i1', name: 'Sri Vidya High School' },
    { id: 'i2', name: 'Sri Vidya College' },
    { id: 'i9', name: 'Another the sender does not reach' },
  ]);
  classes.list.mockResolvedValue([
    { id: 'c5', displayName: 'Class 5', sectionCount: 2 },
    { id: 'c6', displayName: 'Class 6', sectionCount: 1 },
    { id: 'c7', displayName: 'Class 7', sectionCount: 0 },
  ]);
  sections.list.mockImplementation((classId: string) =>
    Promise.resolve(
      classId === 'c5'
        ? [
            { id: 's1', displayName: 'A' },
            { id: 's2', displayName: 'B' },
          ]
        : [{ id: 's3', displayName: 'A' }],
    ),
  );
});

function show(target?: NotifyTarget, onClose = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } });
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <WordsProvider>
          <SendNoticeDialog target={target} onClose={onClose} />
        </WordsProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
  return onClose;
}

type Word = Parameters<typeof inEnglish>[0];
const dialog = () => within(screen.getByRole('dialog'));
const box = (word: Word) => dialog().getByRole('combobox', { name: new RegExp(`^${inEnglish(word)}`) });
const noBox = (word: Word) => dialog().queryByRole('combobox', { name: new RegExp(`^${inEnglish(word)}`) });
const titleBox = () => dialog().getByRole('textbox', { name: /^Title/ });
const bodyBox = () => dialog().getByRole('textbox', { name: /^Description/ });
const sendButton = () => dialog().getByRole('button', { name: inEnglish('sendAction') });
const press = () => userEvent.click(sendButton());
const options = (word: Word) =>
  within(box(word))
    .getAllByRole('option')
    .map((option) => option.textContent);
const ready = () => screen.findByRole('textbox', { name: /^Title/ });
const sent = () => api.send.mock.calls.map(([body]) => body);
const keys = () => api.send.mock.calls.map(([, key]) => key);

async function write(title = 'Holiday', body = 'No school on Friday.') {
  await ready();
  await userEvent.type(titleBox(), title);
  await userEvent.type(bodyBox(), body);
}

describe('the calls', () => {
  it('reads the audiences, and sends with the key', async () => {
    const data = vi.fn().mockResolvedValue({});
    const calls = createAnnouncementsApi({ data } as unknown as ApiClient);
    await calls.audiences();
    expect(data).toHaveBeenLastCalledWith('announcements/audiences');
    const body = { audienceType: 1, title: 'T', body: 'B' };
    await calls.send(body, 'key-1');
    expect(data).toHaveBeenLastCalledWith('announcements', {
      method: 'POST',
      body,
      idempotencyKey: 'key-1',
    });
  });
});

describe('an Owner’s notice', () => {
  it('offers the chosen audiences and every Institution reached, all of them first', async () => {
    show();
    await ready();
    expect(screen.getByRole('dialog', { name: inEnglish('sendNotificationTitle') })).toBeInTheDocument();
    expect(options('sendTo')).toEqual(
      (['sendAudienceAll', 'sendAudienceTeachers', 'sendAudienceStudents'] as const).map((w) => inEnglish(w)),
    );
    expect(options('sendInstitution')).toEqual([
      inEnglish('sendAllInstitutions'),
      'Sri Vidya High School',
      'Sri Vidya College',
    ]);
    expect(box('sendInstitution')).toHaveValue('');
    expect(noBox('sendSection')).not.toBeInTheDocument();
    expect(classes.list).not.toHaveBeenCalled();
  });

  it('sends to every Institution by naming none, says how many are told and closes', async () => {
    const onClose = show();
    await write('  Holiday  ', '  No school on Friday.  ');
    await press();
    expect(await screen.findByText(inEnglish('sendSent', { count: 12 }))).toBeInTheDocument();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(sent()).toEqual([{ audienceType: 1, title: 'Holiday', body: 'No school on Friday.' }]);
    expect(sent()[0]!.institutionId).toBeUndefined();
    expect(keys()[0]).toMatch(/.{8}/);
  });

  it('sends to the audience and the Institution chosen', async () => {
    show();
    await write();
    await userEvent.selectOptions(box('sendTo'), '2');
    await userEvent.selectOptions(box('sendInstitution'), 'i2');
    await press();
    await waitFor(() => expect(api.send).toHaveBeenCalled());
    expect(sent()[0]).toMatchObject({ audienceType: 2, institutionId: 'i2' });
  });

  it('says when there was nobody to tell', async () => {
    api.send.mockResolvedValue({ id: 'an1', recipientCount: 0 });
    show();
    await write();
    await press();
    expect(await screen.findByText(inEnglish('sendSent', { count: 0 }))).toBeInTheDocument();
  });
});

describe('an Admin’s notice', () => {
  it('asks no Institution where there is one, and sends to it', async () => {
    api.audiences.mockResolvedValue(admin);
    show();
    await write();
    expect(noBox('sendInstitution')).not.toBeInTheDocument();
    await press();
    await waitFor(() => expect(api.send).toHaveBeenCalled());
    expect(sent()[0]).toMatchObject({ audienceType: 1, institutionId: 'i1' });
  });

  it('starts on their first Institution where they reach two', async () => {
    api.audiences.mockResolvedValue({ ...admin, institutionIds: ['i2', 'i1'] });
    show();
    await write();
    expect(options('sendInstitution')).toEqual(['Sri Vidya High School', 'Sri Vidya College']);
    await press();
    await waitFor(() => expect(api.send).toHaveBeenCalled());
    expect(sent()[0]!.institutionId).toBe('i1');
  });
});

describe('a teacher’s notice', () => {
  beforeEach(() => api.audiences.mockResolvedValue(teacher));

  it('offers the sections they lead or teach, and sends to the one chosen', async () => {
    show();
    await write();
    expect(institutions.list).not.toHaveBeenCalled();
    expect(classes.list).toHaveBeenCalledWith('i1');
    expect(noBox('sendInstitution')).not.toBeInTheDocument();
    expect(options('sendSection')).toEqual([inEnglish('sendSectionHint'), 'Class 5 · A', 'Class 6 · A']);
    await press();
    expect(dialog().getByText(inEnglish('errorFieldRequired'))).toBeInTheDocument();
    expect(api.send).not.toHaveBeenCalled();
    await userEvent.selectOptions(box('sendSection'), 's3');
    expect(dialog().queryByText(inEnglish('errorFieldRequired'))).not.toBeInTheDocument();
    await press();
    await waitFor(() => expect(api.send).toHaveBeenCalled());
    expect(sent()).toEqual([
      { audienceType: 4, targetSectionId: 's3', title: 'Holiday', body: 'No school on Friday.' },
    ]);
    expect(sent()[0]!.institutionId).toBeUndefined();
  });

  it('leaves out a class that is not theirs', async () => {
    sections.list.mockImplementation((classId: string) =>
      classId === 'c5'
        ? Promise.resolve([{ id: 's1', displayName: 'A' }])
        : Promise.reject(refused(403, 'NOT_ASSIGNED')),
    );
    show();
    await ready();
    expect(options('sendSection')).toEqual([inEnglish('sendSectionHint'), 'Class 5 · A']);
  });

  it('says they have no section, and sends nothing', async () => {
    api.audiences.mockResolvedValue({ ...teacher, sectionIds: [] });
    show();
    await write();
    expect(dialog().getByText(inEnglish('sendNoSections'))).toBeInTheDocument();
    expect(sendButton()).toHaveAttribute('aria-disabled', 'true');
    await press();
    expect(api.send).not.toHaveBeenCalled();
  });

  it('asks nothing of sections where they have no Institution', async () => {
    api.audiences.mockResolvedValue({ ...teacher, institutionIds: [], sectionIds: [] });
    show();
    await ready();
    expect(dialog().getByText(inEnglish('sendNoSections'))).toBeInTheDocument();
    expect(classes.list).not.toHaveBeenCalled();
  });

  it('says that the sections could not be read, and reads again when asked', async () => {
    classes.list.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'));
    show();
    await userEvent.click(await screen.findByRole('button', { name: inEnglish('retry') }));
    await ready();
    expect(options('sendSection')).toContain('Class 5 · A');
  });
});

describe('a message to one person', () => {
  it.each([
    [{ audience: 5, id: 'st1', name: 'Asha Rao' }, 'targetStudentId', 'targetStaffMemberId'],
    [{ audience: 6, id: 'm1', name: 'Ravi Nair' }, 'targetStaffMemberId', 'targetStudentId'],
  ] as const)('names them, asks nothing and sends to them (%o)', async (target, field, other) => {
    show(target);
    await write();
    expect(
      screen.getByRole('dialog', { name: inEnglish('sendNotifyTitle', { name: target.name }) }),
    ).toBeInTheDocument();
    expect(dialog().getByText(inEnglish('sendToPerson'))).toBeInTheDocument();
    expect(dialog().getByText(target.name)).toBeInTheDocument();
    expect(dialog().queryByRole('combobox')).not.toBeInTheDocument();
    await press();
    await waitFor(() => expect(api.send).toHaveBeenCalled());
    expect(sent()[0]).toEqual({
      audienceType: target.audience,
      [field]: target.id,
      title: 'Holiday',
      body: 'No school on Friday.',
    });
    expect(sent()[0]![other]).toBeUndefined();
    expect(api.audiences).not.toHaveBeenCalled();
    expect(institutions.list).not.toHaveBeenCalled();
    expect(classes.list).not.toHaveBeenCalled();
  });

  it('is written from a button that names them', async () => {
    const client = new QueryClient();
    render(
      <QueryClientProvider client={client}>
        <ToastProvider>
          <WordsProvider>
            <NotifyButton target={{ audience: 5, id: 'st1', name: 'Asha Rao' }} />
          </WordsProvider>
        </ToastProvider>
      </QueryClientProvider>,
    );
    const name = inEnglish('sendNotifyTitle', { name: 'Asha Rao' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name }));
    expect(screen.getByRole('dialog', { name })).toBeInTheDocument();
    await userEvent.click(dialog().getByRole('button', { name: inEnglish('cancel') }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('what is written', () => {
  it('has to have a title and a text, each held to what the API takes', async () => {
    show();
    await ready();
    expect(titleBox()).toHaveAttribute('maxlength', '100');
    expect(bodyBox()).toHaveAttribute('maxlength', '1000');
    expect(titleBox()).toHaveAttribute('aria-required', 'true');
    expect(bodyBox()).toHaveAttribute('aria-required', 'true');
    await userEvent.type(titleBox(), '   ');
    await press();
    expect(dialog().getAllByText(inEnglish('errorFieldRequired'))).toHaveLength(2);
    expect(api.send).not.toHaveBeenCalled();
    await userEvent.type(titleBox(), 'Holiday');
    expect(dialog().getAllByText(inEnglish('errorFieldRequired'))).toHaveLength(1);
    await userEvent.type(bodyBox(), 'No school.');
    expect(dialog().queryByText(inEnglish('errorFieldRequired'))).not.toBeInTheDocument();
  });

  it('keeps what was typed while another audience is chosen', async () => {
    show();
    await write();
    await userEvent.selectOptions(box('sendTo'), '3');
    expect(titleBox()).toHaveValue('Holiday');
    expect(bodyBox()).toHaveValue('No school on Friday.');
  });
});

describe('a send', () => {
  it('goes once for a double press, and cannot be closed while on its way', async () => {
    api.send.mockReturnValue(new Promise(() => {}));
    show();
    await write();
    const button = sendButton();
    act(() => {
      button.click();
      button.click();
    });
    await waitFor(() => expect(button).toHaveAttribute('aria-busy', 'true'));
    expect(api.send).toHaveBeenCalledTimes(1);
    expect(dialog().getByRole('button', { name: inEnglish('cancel') })).toBeDisabled();
  });

  it('keeps the key for the same message while it may have gone out, and takes another for a changed one', async () => {
    api.send.mockImplementation(() => Promise.reject(ApiError.network(new Error('offline'))));
    show();
    await write();
    await press();
    await waitFor(() => expect(api.send).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(sendButton()).not.toHaveAttribute('aria-busy'));
    await press();
    await waitFor(() => expect(api.send).toHaveBeenCalledTimes(2));
    expect(keys()[1]).toBe(keys()[0]);
    await waitFor(() => expect(sendButton()).not.toHaveAttribute('aria-busy'));
    await userEvent.type(bodyBox(), ' Stay home.');
    await press();
    await waitFor(() => expect(api.send).toHaveBeenCalledTimes(3));
    expect(keys()[2]).not.toBe(keys()[0]);
  });

  it('takes a new key after a definite refusal', async () => {
    api.send.mockImplementationOnce(() => Promise.reject(refused(403, 'AUDIENCE_NOT_ALLOWED')));
    const onClose = show();
    await write();
    await press();
    expect(await dialog().findByText(inEnglish('errorAudienceNotAllowed'))).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    await press();
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(keys()[1]).not.toBe(keys()[0]);
  });

  it('says that the person or the section is gone', async () => {
    api.send.mockRejectedValue(refused(404, 'NOT_FOUND'));
    show({ audience: 5, id: 'st1', name: 'Asha Rao' });
    await write();
    await press();
    expect(await dialog().findByText(inEnglish('errorSendNotFound'))).toBeInTheDocument();
    expect(titleBox()).toHaveValue('Holiday');
  });

  it('says a refusal of a field under it', async () => {
    api.send.mockRejectedValue(
      refused(400, 'VALIDATION_FAILED', [
        { field: 'title', code: 'INVALID_LENGTH' },
        { field: 'body', code: 'INVALID_LENGTH' },
      ]),
    );
    show();
    await write();
    await press();
    expect(await dialog().findByText('server words for title')).toBeInTheDocument();
    expect(dialog().getByText('server words for body')).toBeInTheDocument();
    // Under the two fields, and nothing above the buttons.
    expect(dialog().getAllByRole('alert')).toHaveLength(2);
  });

  it('says a refusal of a field that is not on screen above the buttons', async () => {
    api.audiences.mockResolvedValue(admin);
    api.send.mockRejectedValue(
      refused(400, 'VALIDATION_FAILED', [{ field: 'institutionId', code: 'INVALID_VALUE' }]),
    );
    show();
    await write();
    await press();
    await waitFor(() => expect(api.send).toHaveBeenCalled());
    expect(await dialog().findByRole('alert')).toBeInTheDocument();
  });
});

describe('what may be sent to', () => {
  it('says when nothing may be', async () => {
    api.audiences.mockResolvedValue({ ...admin, audienceTypes: [5] });
    show();
    expect(await screen.findByText(inEnglish('sendNoAudiences'))).toBeInTheDocument();
    expect(sendButton()).toHaveAttribute('aria-disabled', 'true');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it.each([
    ['the audiences', () => api.audiences.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'))],
    ['the Institutions', () => institutions.list.mockRejectedValueOnce(refused(500, 'INTERNAL_ERROR'))],
  ])('says %s could not be read, and reads again when asked', async (_, fail) => {
    fail();
    show();
    const again = await screen.findByRole('button', { name: inEnglish('retry') });
    expect(sendButton()).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(again);
    await ready();
    expect(sendButton()).not.toHaveAttribute('aria-disabled');
  });

  it('says in the app’s words that the sender may not', async () => {
    api.audiences.mockRejectedValue(refused(403, 'AUDIENCE_NOT_ALLOWED'));
    show();
    expect(await screen.findByText(inEnglish('errorAudienceNotAllowed'))).toBeInTheDocument();
  });

  it('sends nothing while it is still being read', async () => {
    api.audiences.mockReturnValue(new Promise(() => {}));
    show();
    expect(sendButton()).toHaveAttribute('aria-disabled', 'true');
    await press();
    expect(api.send).not.toHaveBeenCalled();
  });
});
