'use client';

import { Suspense, useState } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ApiError } from '@/lib/api/api-error';
import { ROLE } from '@/lib/auth/me';
import { formatSchoolDate } from '@/lib/format/date';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { DeactivateDialog } from '../deactivate-dialog';
import { InstitutionScope, useInstitutionGone } from '../institutions/institution-switcher';
import { ReadFailed } from '../read-failed';
import { RefreshFailed } from '../refresh-failed';
import { SectionDay, type DayClass } from '../section-day';
import { useSectionOptions } from '../section-options';
import { StaffOnly } from '../setup-only';
import { useSchoolToast } from '../toast';
import { EntryDialog } from './entry-dialog';
import { CHANGE_ERRORS, DIARY_ERRORS } from './errors';
import type { DiaryEntry } from './types';
import { useDiary, useRemoveEntry } from './use-diary';

/** What the person may do with the diaries of the Institution on screen. */
interface Rights {
  mayWrite: boolean;
  mayChange: (entry: DiaryEntry) => boolean;
}

/**
 * The diary of a section for a day (API design 10.14a), for Owners, Institution Admins and Teachers or Staff. Owners
 * and Admins write at every Institution they reach, and change every entry; a Teacher writes at their own only, and
 * changes what they wrote.
 */
export function DiaryScreen() {
  const t = useWords();
  return (
    <StaffOnly>
      {({ roleCode, societyId, homeInstitutionId, staffMemberId }) => {
        const admin = roleCode !== ROLE.teacherStaff;
        return (
          <>
            <PageHeader title={t('diaryTitle')} />
            {/* The section and day are read from the address, which a static export only has in the browser. */}
            <Suspense fallback={<CardsSkeleton />}>
              <InstitutionScope societyId={societyId}>
                {(institution) => {
                  const mayWrite = admin || institution.id === homeInstitutionId;
                  return (
                    <Sections
                      institutionId={institution.id}
                      mayWrite={mayWrite}
                      mayChange={(entry) =>
                        mayWrite && (admin || (entry.teacher !== null && entry.teacher.id === staffMemberId))
                      }
                    />
                  );
                }}
              </InstitutionScope>
            </Suspense>
          </>
        );
      }}
    </StaffOnly>
  );
}

function Sections({ institutionId, ...rights }: Rights & { institutionId: string }) {
  const t = useWords();
  const options = useSectionOptions(institutionId);
  useInstitutionGone(options.error);
  if (options.error) {
    return (
      <ReadFailed error={options.error} notFound={t('errorInstitutionNotFound')} onRetry={options.retry} />
    );
  }
  if (!options.ready) return <CardsSkeleton />;
  const classes: DayClass[] = options.classes
    .map((schoolClass) => ({
      ...schoolClass,
      // Named as the register names them: the class is chosen beside them.
      sections: options.sections
        .filter((section) => section.classId === schoolClass.id)
        .map(({ id, ownName }) => ({ id, name: ownName })),
    }))
    // A teacher is given no section of a class where they have none.
    .filter((schoolClass) => schoolClass.sections.length > 0);
  if (classes.length === 0) {
    return <EmptyState title={t('diaryNoSectionsTitle')} description={t('diaryNoSectionsMessage')} />;
  }
  return (
    <SectionDay
      classes={classes}
      words={{
        date: t('diaryDate'),
        notFound: t('errorDiaryNotFound'),
        future: t('errorDiaryFuture'),
        outsideYear: t('errorDiaryOutsideYear'),
        pickTitle: t('diaryChooseSectionTitle'),
        pickMessage: t('diaryChooseSectionMessage'),
      }}
    >
      {(sectionId, day, showDay) => (
        <Diary
          key={sectionId}
          institutionId={institutionId}
          sectionId={sectionId}
          day={day}
          showDay={showDay}
          {...rights}
        />
      )}
    </SectionDay>
  );
}

/** Which dialog is open: the form, empty or of an entry, or the question before an entry is deleted. */
type Open = { form: DiaryEntry | null } | { remove: DiaryEntry } | null;

function Diary({
  institutionId,
  sectionId,
  day,
  showDay,
  mayWrite,
  mayChange,
}: Rights & { institutionId: string; sectionId: string; day: string; showDay: (day: string) => void }) {
  const t = useWords();
  const toast = useSchoolToast();
  const diary = useDiary(institutionId, sectionId, day);
  // A 404 can be the whole Institution's, which the switcher then drops.
  useInstitutionGone(diary.error);
  const remove = useRemoveEntry();
  const attempt = useGuardedWrite();
  const [open, setOpen] = useState<Open>(null);
  // The entry a dialog was about may be gone once it closes, and with it the button that had the keyboard.
  const [list, rescue] = useFocusIfLost<HTMLDivElement>();
  const close = () => {
    setOpen(null);
    remove.reset();
    rescue();
  };
  // A section the person may no longer read is not shown from what was read before.
  const refused = diary.error instanceof ApiError && diary.error.code in DIARY_ERRORS;

  return (
    <div ref={list} tabIndex={-1} className="flex max-w-xl flex-col gap-3 rounded-md">
      {!diary.data || refused ? (
        diary.isError ? (
          <ReadFailed
            error={diary.error}
            words={DIARY_ERRORS}
            onRetry={() => void diary.refetch().then(rescue)}
          />
        ) : (
          <CardsSkeleton />
        )
      ) : (
        <>
          {diary.isError ? <RefreshFailed /> : null}
          {mayWrite ? (
            <Button variant="secondary" className="self-start" onClick={() => setOpen({ form: null })}>
              {t('diaryAdd')}
            </Button>
          ) : null}
          {diary.data.length === 0 ? (
            <EmptyState title={t('diaryEmptyTitle')} description={t('diaryEmptyMessage')} />
          ) : (
            <ul className="flex flex-col gap-3">
              {diary.data.map((entry) => (
                <li key={entry.id}>
                  <Entry
                    entry={entry}
                    onEdit={mayChange(entry) ? () => setOpen({ form: entry }) : undefined}
                    onDelete={mayChange(entry) ? () => setOpen({ remove: entry }) : undefined}
                  />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {open && 'form' in open ? (
        <EntryDialog
          institutionId={institutionId}
          sectionId={sectionId}
          day={day}
          entry={open.form ?? undefined}
          onClose={close}
          onSaved={(saved) => {
            close();
            showDay(saved.diaryDate);
          }}
        />
      ) : null}
      {open && 'remove' in open ? (
        <DeactivateDialog
          title={t('diaryDeleteTitle')}
          consequence={t('diaryDeleteMessage')}
          confirmLabel={t('diaryDeleteConfirm')}
          pending={remove.isPending}
          error={remove.error}
          words={CHANGE_ERRORS}
          onCancel={close}
          onConfirm={() =>
            attempt(
              (settled) => remove.mutate(open.remove.id, settled),
              () => {
                close();
                toast(t('diaryDeleted'));
              },
            )
          }
        />
      ) : null}
    </div>
  );
}

function Entry({
  entry,
  onEdit,
  onDelete,
}: {
  entry: DiaryEntry;
  /** Both are given to the people who may change the entry, and neither otherwise. */
  onEdit?: () => void;
  onDelete?: () => void;
}) {
  const t = useWords();
  return (
    <article className="flex flex-col gap-1 rounded-xl border border-line bg-surface p-5">
      <h2 className="text-body font-semibold wrap-anywhere">{entry.subject.name}</h2>
      <p className="text-caption text-ink-secondary">{formatSchoolDate(entry.diaryDate)}</p>
      <p className="mt-1 text-body wrap-anywhere whitespace-pre-line">{entry.description}</p>
      {entry.teacher ? (
        <p className="text-caption wrap-anywhere text-ink-secondary">
          {t('diaryBy', { teacher: entry.teacher.displayName })}
        </p>
      ) : null}
      {onEdit && onDelete ? (
        <div className="mt-2 flex flex-wrap gap-2">
          {/* Each button says which entry it is of. */}
          <Button
            variant="secondary"
            size="sm"
            aria-label={`${t('diaryEdit')}: ${entry.subject.name}`}
            onClick={onEdit}
          >
            {t('diaryEdit')}
          </Button>
          <Button
            variant="tertiary"
            size="sm"
            aria-label={`${t('diaryDelete')}: ${entry.subject.name}`}
            onClick={onDelete}
          >
            {t('diaryDelete')}
          </Button>
        </div>
      ) : null}
    </article>
  );
}
