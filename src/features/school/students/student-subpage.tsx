'use client';

import type { UseQueryResult } from '@tanstack/react-query';
import type { Route } from 'next';
import type { ReactNode } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { ApiError } from '@/lib/api/api-error';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { useWords, type WordKey } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { ChosenRecord } from '../chosen-record';
import { classroomStudentHref } from '../classroom/classroom-href';
import { CLASSROOM_ERRORS } from '../classroom/errors';
import { fullName } from '../display-name';
import type { ErrorWords } from '../errors';
import { ReadFailed } from '../read-failed';
import { SetupOnly, TeacherOnly } from '../setup-only';
import { studentHref } from './student-href';
import { useClassroomStudent, useStudent } from './use-students';

/** Whose page it is, as far as it needs to know. */
export interface SubpageStudent {
  id: string;
  institutionId: string;
  firstName: string;
  lastName: string | null;
}

interface Subpage {
  title: string;
  children: (student: SubpageStudent) => ReactNode;
}

/** A page about one student, under their profile, for Owners and Institution Admins: School setup → Students. */
export function AdminStudentPage(page: Subpage) {
  const t = useWords();
  return (
    <SetupOnly>
      {() => (
        <ChosenRecord notFound={t('errorStudentProfileNotFound')}>
          {(id) => <OfStudent id={id} {...page} />}
        </ChosenRecord>
      )}
    </SetupOnly>
  );
}

/** A page about one student, under their profile, for their teacher: My students. */
export function TeacherStudentPage(page: Subpage) {
  const t = useWords();
  return (
    <TeacherOnly>
      {() => (
        <ChosenRecord notFound={t('errorStudentProfileNotFound')}>
          {(id) => <OfClassroomStudent id={id} {...page} />}
        </ChosenRecord>
      )}
    </TeacherOnly>
  );
}

const PROFILE_ERRORS: ErrorWords = { NOT_FOUND: 'errorStudentProfileNotFound' };

function OfStudent({ id, ...page }: Subpage & { id: string }) {
  return (
    <Frame
      {...page}
      query={useStudent(id)}
      errors={PROFILE_ERRORS}
      list={{ word: 'studentsTitle', href: '/school/students' }}
      profile={studentHref(id)}
    />
  );
}

function OfClassroomStudent({ id, ...page }: Subpage & { id: string }) {
  return (
    <Frame
      {...page}
      query={useClassroomStudent(id)}
      errors={CLASSROOM_ERRORS}
      list={{ word: 'classroomTitle', href: '/school/my-students' }}
      profile={classroomStudentHref(id)}
    />
  );
}

/** Whose page it is, over what it shows of them. */
function Frame({
  title,
  children,
  query,
  errors,
  list,
  profile,
}: Subpage & {
  query: UseQueryResult<SubpageStudent>;
  /** The codes that say the person may not see this student. */
  errors: ErrorWords;
  list: { word: WordKey; href: Route };
  profile: Route;
}) {
  const t = useWords();
  const refused = query.error instanceof ApiError && query.error.code in errors;
  const student = refused ? undefined : query.data;
  const name = student ? fullName(student) : t('studentProfileTitle');
  // What Try again reads takes its button away with it.
  const [box, rescue] = useFocusIfLost<HTMLDivElement>();
  return (
    <>
      <PageHeader
        title={title}
        meta={student ? <span className="block text-body wrap-anywhere">{name}</span> : undefined}
        breadcrumb={
          <Breadcrumbs
            label={t('webBreadcrumb')}
            items={[
              { label: t(list.word as 'retry'), href: list.href },
              { label: name, href: profile },
              { label: title },
            ]}
          />
        }
      />
      <div ref={box} tabIndex={-1} className="rounded-md">
        {student ? (
          <div className="flex max-w-xl flex-col gap-4">{children(student)}</div>
        ) : query.isError ? (
          <ReadFailed error={query.error} words={errors} onRetry={() => void query.refetch().then(rescue)} />
        ) : (
          <CardsSkeleton />
        )}
      </div>
    </>
  );
}
