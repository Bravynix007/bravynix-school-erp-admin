'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { EmptyState } from '@/components/ui/empty-state';
import { useOneAtATime } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { ChosenRecord } from '../chosen-record';
import { fullName } from '../display-name';
import { ReadFailed } from '../read-failed';
import { RefreshFailed } from '../refresh-failed';
import { SetupOnly } from '../setup-only';
import { useSchoolToast } from '../toast';
import { useEditRead } from '../use-edit-read';
import { StudentForm } from './student-form';
import { studentHref } from './student-href';
import { studentChange } from './student-values';
import type { Student } from './types';
import { useChangeStudent, useStudent } from './use-students';

/** School setup → Students → one student → Edit (STU-04), for Owners and Institution Admins. */
export function StudentEditScreen() {
  const t = useWords();
  return (
    <SetupOnly>
      {() => <ChosenRecord notFound={t('errorStudentNotFound')}>{(id) => <EditById id={id} />}</ChosenRecord>}
    </SetupOnly>
  );
}

function EditById({ id }: { id: string }) {
  const t = useWords();
  const query = useStudent(id, { readAgain: true });
  const { form, ...edit } = useEditRead(query);
  // A deactivated student cannot be edited (STU-04 is 404).
  const gone = edit.record?.status === 0;
  const name = query.data ? fullName(query.data) : undefined;
  return (
    <>
      <PageHeader
        title={t('studentEditTitle')}
        breadcrumb={
          <Breadcrumbs
            label={t('webBreadcrumb')}
            items={[
              { label: t('studentsTitle'), href: '/school/students' },
              ...(name ? [{ label: name, href: studentHref(id) }] : []),
              { label: t('studentEditTitle') },
            ]}
          />
        }
      />
      {gone ? (
        <EmptyState title={t('errorStudentNotFound')} />
      ) : edit.record ? (
        <div ref={form} className="flex flex-col gap-4">
          {query.isError ? <RefreshFailed /> : null}
          <EditForm key={edit.key} student={edit.record} onReload={edit.startAgain} />
        </div>
      ) : query.isError ? (
        <ReadFailed
          error={query.error}
          notFound={t('errorStudentNotFound')}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <CardsSkeleton />
      )}
    </>
  );
}

function EditForm({ student, onReload }: { student: Student; onReload: () => Promise<void> }) {
  const t = useWords();
  const router = useRouter();
  const toast = useSchoolToast();
  const save = useChangeStudent(student.id);
  const oneAtATime = useOneAtATime();
  // What the form started from. Its version goes with the save, so a change made meanwhile is not written over.
  const [start] = useState(student);
  const href = studentHref(start.id);
  return (
    <StudentForm
      institutionId={start.institutionId}
      existing={start}
      saving={save.isPending}
      error={save.error}
      cancelHref={href}
      onReload={() => void onReload()}
      onSave={(values) =>
        oneAtATime((release) =>
          save.mutate(studentChange(values, start.version), {
            onSuccess: (saved) => {
              toast(t('studentSaved', { name: fullName(saved) }));
              router.replace(href);
            },
            onError: release,
          }),
        )
      }
    />
  );
}
