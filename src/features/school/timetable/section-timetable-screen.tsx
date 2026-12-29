'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { useFocusIfLost, useFocusWhenGone } from '@/lib/hooks/use-focus-if-lost';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { useClasses } from '../classes/use-classes';
import { DeactivateDialog } from '../deactivate-dialog';
import { ReadFailed, retryFailed } from '../read-failed';
import { sectionsHref } from '../sections/sections-href';
import { useSections } from '../sections/use-sections';
import { SetupOnly } from '../setup-only';
import { useSchoolToast } from '../toast';
import { EntryDialog } from './entry-dialog';
import { ENTRY_ERRORS } from './errors';
import type { TimetableEntry } from './types';
import { useRemoveEntry, useSectionWeek } from './use-timetable';
import { Week } from './week';

/**
 * School setup → Classes → a section → Timetable: the week of one section (TT-01), which an Owner or an Institution
 * Admin arranges: they add, change and delete its lessons and breaks (TT-02 to TT-04).
 */
export function SectionTimetableScreen() {
  return (
    <SetupOnly>
      {() => (
        // `useSearchParams` needs a Suspense boundary in a static export.
        <Suspense fallback={<CardsSkeleton />}>
          <FromAddress />
        </Suspense>
      )}
    </SetupOnly>
  );
}

function FromAddress() {
  const t = useWords();
  const address = useSearchParams();
  const institutionId = address.get('institution');
  const classId = address.get('class');
  const sectionId = address.get('section');
  if (!institutionId || !classId || !sectionId) {
    return (
      <>
        <Heading />
        <EmptyState title={t('errorTimetableNotFound')} />
      </>
    );
  }
  return <OfSection key={sectionId} institutionId={institutionId} classId={classId} sectionId={sectionId} />;
}

/** The title and the way back, with the section's name once it is known. */
function Heading({ name, back }: { name?: string; back?: { institutionId: string; classId: string } }) {
  const t = useWords();
  return (
    <PageHeader
      title={t('timetableTitle')}
      meta={name ? <span className="wrap-anywhere">{name}</span> : undefined}
      breadcrumb={
        <Breadcrumbs
          label={t('webBreadcrumb')}
          items={[
            { label: t('classesTitle'), href: '/school/classes' },
            ...(back
              ? [{ label: t('sectionsTitle'), href: sectionsHref(back.institutionId, back.classId) }]
              : []),
            { label: t('timetableTitle') },
          ]}
        />
      }
    />
  );
}

/** Finds the section among those of its class, which names it, then shows its week. */
function OfSection({
  institutionId,
  classId,
  sectionId,
}: {
  institutionId: string;
  classId: string;
  sectionId: string;
}) {
  const t = useWords();
  const classes = useClasses(institutionId);
  const sections = useSections(institutionId, classId);
  const schoolClass = classes.data?.find((one) => one.id === classId);
  const section = sections.data?.find((one) => one.id === sectionId);
  const back = { institutionId, classId };
  const name = schoolClass && section ? `${schoolClass.displayName} - ${section.displayName}` : undefined;
  // The section can be closed while its week is being arranged, and Try again goes once the section is found.
  const [page, rescue] = useFocusWhenGone<HTMLDivElement>(name !== undefined);
  const failed = [classes, sections].find((query) => query.isError && !query.data);

  return (
    <div ref={page} tabIndex={-1} className="rounded-md">
      <Heading name={name} back={back} />
      {name !== undefined ? (
        <Arranged institutionId={institutionId} sectionId={sectionId} />
      ) : failed ? (
        <ReadFailed
          error={failed.error}
          notFound={t('errorTimetableNotFound')}
          onRetry={() => void retryFailed([classes, sections]).then(rescue)}
        />
      ) : classes.isPending || sections.isPending ? (
        <CardsSkeleton />
      ) : (
        <EmptyState title={t('errorTimetableNotFound')} />
      )}
    </div>
  );
}

/** Which dialog is open: the form, empty or of an entry, or the question before an entry is deleted. */
type Open = { form: TimetableEntry | null } | { remove: TimetableEntry } | null;

function Arranged({ institutionId, sectionId }: { institutionId: string; sectionId: string }) {
  const t = useWords();
  const toast = useSchoolToast();
  const week = useSectionWeek(institutionId, sectionId);
  const remove = useRemoveEntry(institutionId);
  const attempt = useGuardedWrite();
  const [open, setOpen] = useState<Open>(null);
  // The entry a dialog was about may move or go once it closes, and with it the button that had the keyboard.
  const [page, rescue] = useFocusIfLost<HTMLDivElement>();
  const close = () => {
    setOpen(null);
    remove.reset();
    rescue();
  };

  return (
    <div ref={page} tabIndex={-1} className="flex flex-col gap-4 rounded-md">
      <Week
        query={week}
        add={
          <Button variant="secondary" className="self-start" onClick={() => setOpen({ form: null })}>
            {t('timetableEntryAdd')}
          </Button>
        }
        arrange={{
          onEdit: (entry) => setOpen({ form: entry }),
          onDelete: (entry) => setOpen({ remove: entry }),
        }}
      />
      {open && 'form' in open ? (
        <EntryDialog
          institutionId={institutionId}
          sectionId={sectionId}
          entry={open.form ?? undefined}
          onClose={close}
        />
      ) : null}
      {open && 'remove' in open ? (
        <DeactivateDialog
          title={t('timetableEntryDeleteTitle')}
          consequence={t('timetableEntryDeleteMessage')}
          confirmLabel={t('timetableEntryDelete')}
          pending={remove.isPending}
          error={remove.error}
          words={ENTRY_ERRORS}
          onCancel={close}
          onConfirm={() =>
            attempt(
              (settled) => remove.mutate(open.remove.id, settled),
              () => {
                close();
                toast(t('timetableEntryDeleted'));
              },
            )
          }
        />
      ) : null}
    </div>
  );
}
