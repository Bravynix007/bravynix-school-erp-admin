'use client';

import { useRouter } from 'next/navigation';
import { PageHeader } from '@/components/shell/page-header';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { useOneAtATime } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { useSchoolToast } from '../toast';
import { NoteForm } from './note-form';
import { useSaveNote } from './use-notes';

/** My Notes → New note (NOTE-02). */
export function NoteAddScreen() {
  const t = useWords();
  const router = useRouter();
  const toast = useSchoolToast();
  const save = useSaveNote();
  const oneAtATime = useOneAtATime();
  return (
    <>
      <PageHeader
        title={t('noteAddTitle')}
        breadcrumb={
          <Breadcrumbs
            label={t('webBreadcrumb')}
            items={[{ label: t('notesTitle'), href: '/school/notes' }, { label: t('noteAddTitle') }]}
          />
        }
      />
      <NoteForm
        saving={save.isPending}
        error={save.error}
        cancelHref="/school/notes"
        onSave={(fields) =>
          oneAtATime((release) =>
            save.mutate(fields, {
              onSuccess: () => {
                toast(t('noteSaved'));
                router.replace('/school/notes');
              },
              onError: release,
            }),
          )
        }
      />
    </>
  );
}
