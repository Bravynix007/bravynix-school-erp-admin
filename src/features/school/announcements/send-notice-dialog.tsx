'use client';

import { useState } from 'react';
import { FormDialog } from '@/components/shell/form-dialog';
import { InlineAlert } from '@/components/ui/inline-alert';
import { KeyValueList } from '@/components/ui/key-value-list';
import { Select } from '@/components/ui/select';
import { TextField } from '@/components/ui/text-field';
import { Textarea } from '@/components/ui/textarea';
import { formProblems } from '@/lib/api/field-errors';
import { useIdempotencyKey } from '@/lib/api/idempotency';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords, type WordKey } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import type { ErrorWords } from '../errors';
import { ReadFailed } from '../read-failed';
import { SaveRefused } from '../save-refused';
import { useSchoolToast } from '../toast';
import { useSchoolForm } from '../use-school-form';
import { AUDIENCE, type NewAnnouncement, type NotifyTarget, type SentAnnouncement } from './types';
import { useSendAnnouncement, useSendChoices, type SendChoices } from './use-announcements';

/** The longest a title and a text may be (API design 10.23). */
const LONGEST_TITLE = 100;
const LONGEST_BODY = 1000;

/** What ANN-01 and ANN-02 refuse with beyond the common codes, in the app's words. */
const SEND_ERRORS: ErrorWords = {
  AUDIENCE_NOT_ALLOWED: 'errorAudienceNotAllowed',
  NOT_FOUND: 'errorSendNotFound',
};

const AUDIENCE_WORDS: Record<number, WordKey> = {
  [AUDIENCE.all]: 'sendAudienceAll',
  [AUDIENCE.teachers]: 'sendAudienceTeachers',
  [AUDIENCE.students]: 'sendAudienceStudents',
  [AUDIENCE.section]: 'sendAudienceSection',
};

/** The value of the Institution choice that means every Institution of the Society. */
const EVERY_INSTITUTION = '';

/**
 * Send notification (ANN-01, PRD 7.17): to an audience, or with a `target` the "Notify Asha" of a student's or a
 * staff member's profile. Mounted only while open.
 */
export function SendNoticeDialog({ target, onClose }: { target?: NotifyTarget; onClose: () => void }) {
  const t = useWords();
  const { choices, error: unread, retry } = useSendChoices(target === undefined);
  const send = useSendAnnouncement();
  const keyForSend = useIdempotencyKey(send.error);
  const attempt = useGuardedWrite();
  const toast = useSchoolToast();
  const [chosenAudience, setAudience] = useState<number>();
  const [chosenInstitution, setInstitution] = useState<string>();
  const [section, setSection] = useState('');
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const { body, ...form } = useSchoolForm<HTMLDivElement>(send.error);

  const audience = target?.audience ?? chosenAudience ?? choices?.audiences[0];
  const toSection = audience === AUDIENCE.section;
  // Named only where there is more than one to name, for the first three audiences.
  const asksInstitution = !target && !toSection && (choices?.institutions.length ?? 0) > 1;
  const institution =
    chosenInstitution ?? (choices?.everyInstitution ? EVERY_INSTITUTION : choices?.institutions[0]?.id);
  // Nothing to send to: still being read, none offered, or a teacher with no section.
  const nowhere =
    !choices || (!target && choices.audiences.length === 0) || (toSection && choices.sections.length === 0);

  function submit() {
    const written = { title: title.trim(), body: text.trim() };
    const problems = formProblems({
      title: written.title === '' && t('errorFieldRequired'),
      body: written.body === '' && t('errorFieldRequired'),
      targetSectionId: toSection && section === '' && t('errorFieldRequired'),
    });
    if (!form.accept(problems)) return;
    const announcement: NewAnnouncement = {
      audienceType: audience!,
      institutionId:
        target || toSection
          ? undefined
          : (asksInstitution ? institution : choices!.institutions[0]?.id) || undefined,
      targetSectionId: toSection ? section : undefined,
      targetStudentId: target?.audience === AUDIENCE.student ? target.id : undefined,
      targetStaffMemberId: target?.audience === AUDIENCE.staffMember ? target.id : undefined,
      ...written,
    };
    // A message changed since the last try is another message, with a key of its own.
    attempt<SentAnnouncement>(
      (settled) =>
        send.mutate({ body: announcement, key: keyForSend(JSON.stringify(announcement)) }, settled),
      ({ recipientCount }) => {
        onClose();
        toast(t('sendSent', { count: recipientCount }));
      },
    );
  }

  return (
    <FormDialog
      title={target ? t('sendNotifyTitle', { name: target.name }) : t('sendNotificationTitle')}
      submitLabel={t('sendAction')}
      dismissLabel={t('cancel')}
      submitDisabled={nowhere}
      write={{ pending: send.isPending, error: null }}
      onClose={onClose}
      onSubmit={submit}
    >
      {!choices ? (
        unread ? (
          <ReadFailed error={unread} words={SEND_ERRORS} onRetry={() => void retry()} />
        ) : (
          <CardsSkeleton />
        )
      ) : !target && choices.audiences.length === 0 ? (
        <p className="text-body">{t('sendNoAudiences')}</p>
      ) : (
        <div ref={body} className="flex flex-col gap-4">
          {target ? (
            <KeyValueList items={[{ label: t('sendToPerson'), value: target.name }]} />
          ) : (
            <ChoiceFields
              choices={choices}
              audience={audience!}
              onAudience={setAudience}
              institution={asksInstitution ? institution : undefined}
              institutionError={form.errorOf('institutionId')}
              onInstitution={(id) => {
                setInstitution(id);
                form.edit('institutionId');
              }}
              section={section}
              sectionError={form.errorOf('targetSectionId')}
              onSection={(id) => {
                setSection(id);
                form.edit('targetSectionId');
              }}
            />
          )}
          <TextField
            label={t('sendFieldTitle')}
            requiredMark
            maxLength={LONGEST_TITLE}
            value={title}
            error={form.errorOf('title')}
            onChange={(event) => {
              setTitle(event.target.value);
              form.edit('title');
            }}
          />
          <Textarea
            label={t('sendFieldBody')}
            requiredMark
            rows={6}
            maxLength={LONGEST_BODY}
            value={text}
            error={form.errorOf('body')}
            onChange={(event) => {
              setText(event.target.value);
              form.edit('body');
            }}
          />
        </div>
      )}
      <SaveRefused
        error={form.error}
        // A refusal of a field that is not on screen is said above the buttons.
        fields={
          new Set([
            'title',
            'body',
            ...(toSection ? ['targetSectionId'] : []),
            ...(asksInstitution ? ['institutionId'] : []),
          ])
        }
        words={SEND_ERRORS}
      />
    </FormDialog>
  );
}

/** Who it goes to: the audience, then the Institution or the section it needs. */
function ChoiceFields({
  choices,
  audience,
  onAudience,
  institution,
  institutionError,
  onInstitution,
  section,
  sectionError,
  onSection,
}: {
  choices: SendChoices;
  audience: number;
  onAudience: (audience: number) => void;
  /** Absent where the sender does not name one. */
  institution: string | undefined;
  institutionError: string | undefined;
  onInstitution: (id: string) => void;
  section: string;
  sectionError: string | undefined;
  onSection: (id: string) => void;
}) {
  const t = useWords();
  return (
    <>
      <Select
        label={t('sendTo')}
        requiredMark
        value={String(audience)}
        options={choices.audiences.map((one) => ({
          value: String(one),
          label: t(AUDIENCE_WORDS[one] as 'errorGeneric'),
        }))}
        onChange={(event) => onAudience(Number(event.target.value))}
      />
      {institution === undefined ? null : (
        <Select
          label={t('sendInstitution')}
          requiredMark
          value={institution}
          error={institutionError}
          options={[
            ...(choices.everyInstitution
              ? [{ value: EVERY_INSTITUTION, label: t('sendAllInstitutions') }]
              : []),
            ...choices.institutions.map((one) => ({ value: one.id, label: one.name })),
          ]}
          onChange={(event) => onInstitution(event.target.value)}
        />
      )}
      {audience !== AUDIENCE.section ? null : choices.sections.length === 0 ? (
        <InlineAlert tone="info">{t('sendNoSections')}</InlineAlert>
      ) : (
        <Select
          label={t('sendSection')}
          requiredMark
          placeholder={t('sendSectionHint')}
          value={section}
          error={sectionError}
          options={choices.sections.map((one) => ({ value: one.id, label: one.name }))}
          onChange={(event) => onSection(event.target.value)}
        />
      )}
    </>
  );
}
