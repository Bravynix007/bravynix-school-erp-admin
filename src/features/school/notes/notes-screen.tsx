'use client';

import { IconPinFilled } from '@tabler/icons-react';
import Link from 'next/link';
import { PageHeader } from '@/components/shell/page-header';
import { EmptyState } from '@/components/ui/empty-state';
import { LinkButton } from '@/components/ui/link-button';
import { formatInstant } from '@/lib/format/date';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { ReadFailed } from '../read-failed';
import { RefreshFailed } from '../refresh-failed';
import { NOTE_ERRORS } from './errors';
import { noteHref } from './notes-href';
import type { Note } from './types';
import { useNotes } from './use-notes';

/** "My Notes" (PRD 7.10): the person's own notes, pinned first. Private to the person, in every role. */
export function NotesScreen() {
  const t = useWords();
  return (
    <>
      <PageHeader
        title={t('notesTitle')}
        actions={<LinkButton href="/school/notes/add">{t('notesAdd')}</LinkButton>}
      />
      <List />
    </>
  );
}

function List() {
  const t = useWords();
  const notes = useNotes();
  // Try again goes once the notes are read.
  const [box, rescue] = useFocusIfLost<HTMLDivElement>();
  return (
    <div ref={box} tabIndex={-1} className="flex max-w-3xl flex-col gap-3 rounded-md">
      {notes.data && notes.isError ? <RefreshFailed /> : null}
      {!notes.data ? (
        notes.isError ? (
          <ReadFailed
            error={notes.error}
            words={NOTE_ERRORS}
            onRetry={() => void notes.refetch().then(rescue)}
          />
        ) : (
          <CardsSkeleton />
        )
      ) : notes.data.length === 0 ? (
        <EmptyState title={t('notesEmptyTitle')} description={t('notesEmptyMessage')} />
      ) : (
        <ul className="divide-y divide-line-subtle overflow-hidden rounded-xl border border-line bg-surface">
          {notes.data.map((note) => (
            <Row key={note.id} note={note} />
          ))}
        </ul>
      )}
    </div>
  );
}

/** The whole row opens the note: by its title, or by its text when it has none. */
function Row({ note }: { note: Note }) {
  const t = useWords();
  const link = (text: string, className: string) => (
    <Link href={noteHref(note.id)} className={`after:absolute after:inset-0 hover:underline ${className}`}>
      {text}
    </Link>
  );
  return (
    <li className="relative flex items-start gap-3 p-4 hover:bg-sunken/50">
      <div className="min-w-0 flex-1">
        {note.title ? (
          <>
            <p className="text-body font-semibold break-words">{link(note.title, '')}</p>
            <p className="line-clamp-3 text-body break-words whitespace-pre-line">{note.content}</p>
          </>
        ) : (
          <p className="text-body break-words whitespace-pre-line">{link(note.content, 'line-clamp-3')}</p>
        )}
        <p className="mt-1 text-caption text-ink-secondary">{formatInstant(note.updatedAt)}</p>
      </div>
      {note.isPinned ? (
        <p className="shrink-0 text-primary">
          <IconPinFilled size={18} aria-hidden="true" />
          <span className="sr-only">{t('notesPinned')}</span>
        </p>
      ) : null}
    </li>
  );
}
