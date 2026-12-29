'use client';

import { useRouter } from 'next/navigation';
import { PageHeader } from '@/components/shell/page-header';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { useOneAtATime } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { ChosenRecord } from '../chosen-record';
import { EditRecord } from '../edit-record';
import { useSchoolToast } from '../toast';
import { useEditRead } from '../use-edit-read';
import { NoteForm } from './note-form';
import { noteHref } from './notes-href';
import type { Note } from './types';
import { useNote, useSaveNote } from './use-notes';

/** One note → Edit note (NOTE-03). */
export function NoteEditScreen() {
  const t = useWords();
  return <ChosenRecord notFound={t('errorNoteNotFound')}>{(id) => <EditById id={id} />}</ChosenRecord>;
}

function EditById({ id }: { id: string }) {
  const t = useWords();
  const query = useNote(id, { readAgain: true });
  const { form, ...edit } = useEditRead(query);
  return (
    <>
      <PageHeader
        title={t('noteEditTitle')}
        breadcrumb={
          <Breadcrumbs
            label={t('webBreadcrumb')}
            items={[
              { label: t('notesTitle'), href: '/school/notes' },
              ...(query.data ? [{ label: query.data.title ?? t('noteTitle'), href: noteHref(id) }] : []),
              { label: t('noteEdit') },
            ]}
          />
        }
      />
      <EditRecord query={query} formRef={form} edit={edit} notFound={t('errorNoteNotFound')}>
        {(note) => <EditForm note={note} />}
      </EditRecord>
    </>
  );
}

function EditForm({ note }: { note: Note }) {
  const t = useWords();
  const router = useRouter();
  const toast = useSchoolToast();
  const save = useSaveNote(note.id);
  const oneAtATime = useOneAtATime();
  const href = noteHref(note.id);
  return (
    <NoteForm
      existing={note}
      saving={save.isPending}
      error={save.error}
      cancelHref={href}
      onSave={(fields) =>
        oneAtATime((release) =>
          save.mutate(fields, {
            onSuccess: () => {
              toast(t('noteSaved'));
              router.replace(href);
            },
            onError: release,
          }),
        )
      }
    />
  );
}
