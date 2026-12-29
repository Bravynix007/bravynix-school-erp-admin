'use client';

import { IconPinned, IconPinnedOff } from '@tabler/icons-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { Button } from '@/components/ui/button';
import { LinkButton } from '@/components/ui/link-button';
import { ApiError } from '@/lib/api/api-error';
import { formatInstant } from '@/lib/format/date';
import { useFocusWhenGone } from '@/lib/hooks/use-focus-if-lost';
import { useGuardedWrite, useOneAtATime } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { ChosenRecord } from '../chosen-record';
import { DeactivateDialog } from '../deactivate-dialog';
import { DetailCard } from '../details';
import { ReadFailed } from '../read-failed';
import { RefreshFailed } from '../refresh-failed';
import { useSchoolToast } from '../toast';
import { WriteFailed } from '../write-failed';
import { NOTE_ERRORS } from './errors';
import { noteEditHref } from './notes-href';
import type { Note } from './types';
import { useDeleteNote, useNote, usePinNote } from './use-notes';

/** One note read in full (PRD 7.10), with its date, and the pin, edit and delete of it (NOTE-03, NOTE-04). */
export function NoteScreen() {
  const t = useWords();
  return <ChosenRecord notFound={t('errorNoteNotFound')}>{(id) => <NoteById id={id} />}</ChosenRecord>;
}

function NoteById({ id }: { id: string }) {
  const t = useWords();
  const query = useNote(id);
  const pin = usePinNote(id);
  // A note that was deleted is not shown from what was read before.
  const gone = query.error instanceof ApiError && query.error.code === 'NOT_FOUND';
  const note = gone ? undefined : query.data;
  // The keyboard stays on the page when the buttons go, as for a note found gone, and when Try again does.
  const [page, rescue] = useFocusWhenGone<HTMLDivElement>(note !== undefined);
  const title = note?.title ?? t('noteTitle');
  return (
    <div ref={page} tabIndex={-1} className="rounded-md">
      <PageHeader
        title={title}
        actions={note ? <Actions note={note} pin={pin} /> : undefined}
        breadcrumb={
          <Breadcrumbs
            label={t('webBreadcrumb')}
            items={[{ label: t('notesTitle'), href: '/school/notes' }, { label: title }]}
          />
        }
      />
      {note ? (
        <div className="flex max-w-3xl flex-col gap-4">
          {query.isError ? <RefreshFailed /> : null}
          {pin.error ? <WriteFailed error={pin.error} words={NOTE_ERRORS} /> : null}
          <DetailCard>
            <p className="text-caption text-ink-secondary">
              {t('noteUpdated', { when: formatInstant(note.updatedAt) })}
            </p>
            <p className="mt-2 text-body break-words whitespace-pre-wrap">{note.content}</p>
          </DetailCard>
        </div>
      ) : query.isError ? (
        <ReadFailed
          error={query.error}
          words={NOTE_ERRORS}
          onRetry={() => void query.refetch().then(rescue)}
        />
      ) : (
        <CardsSkeleton />
      )}
    </div>
  );
}

function Actions({ note, pin }: { note: Note; pin: ReturnType<typeof usePinNote> }) {
  const t = useWords();
  const router = useRouter();
  const toast = useSchoolToast();
  const remove = useDeleteNote(note.id);
  const guarded = useGuardedWrite();
  const oneAtATime = useOneAtATime();
  const [asked, setAsked] = useState(false);
  const Pin = note.isPinned ? IconPinnedOff : IconPinned;
  return (
    <>
      <Button
        variant="secondary"
        icon={<Pin size={16} aria-hidden="true" />}
        loading={pin.isPending}
        onClick={() => guarded((settled) => pin.mutate(!note.isPinned, settled))}
      >
        {t(note.isPinned ? 'noteUnpin' : 'notePin')}
      </Button>
      <LinkButton href={noteEditHref(note.id)} variant="secondary">
        {t('noteEdit')}
      </LinkButton>
      <Button
        variant="secondary"
        onClick={() => {
          remove.reset();
          setAsked(true);
        }}
      >
        {t('noteDelete')}
      </Button>
      <DeactivateDialog
        open={asked}
        title={t('noteDeleteTitle')}
        consequence={t('noteDeleteMessage')}
        confirmLabel={t('noteDeleteConfirm')}
        pending={remove.isPending}
        error={remove.error}
        words={NOTE_ERRORS}
        // Held once it has gone through: the page is on its way out.
        onConfirm={() =>
          oneAtATime((release) =>
            remove.mutate(undefined, {
              onSuccess: () => {
                toast(t('noteDeleted'));
                router.replace('/school/notes');
              },
              onError: release,
            }),
          )
        }
        onCancel={() => setAsked(false)}
      />
    </>
  );
}
