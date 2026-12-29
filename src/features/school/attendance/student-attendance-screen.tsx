'use client';

import type { UseQueryResult } from '@tanstack/react-query';
import type { Route } from 'next';
import { PageHeader } from '@/components/shell/page-header';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { ApiError } from '@/lib/api/api-error';
import { useWords, type WordKey } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { ChosenRecord } from '../chosen-record';
import { classroomStudentHref } from '../classroom/classroom-href';
import { CLASSROOM_ERRORS } from '../classroom/errors';
import { fullName } from '../display-name';
import type { ErrorWords } from '../errors';
import { ReadFailed } from '../read-failed';
import { SetupOnly, TeacherOnly } from '../setup-only';
import { studentHref } from '../students/student-href';
import { useClassroomStudent, useStudent } from '../students/use-students';
import { StudentCalendar } from './student-calendar';

/** School setup → Students → a student's attendance, for Owners and Institution Admins. */
export function StudentAttendanceScreen() {
  const t = useWords();
  return (
    <SetupOnly>
      {() => (
        <ChosenRecord notFound={t('errorStudentProfileNotFound')}>
          {(id) => <OfStudent id={id} />}
        </ChosenRecord>
      )}
    </SetupOnly>
  );
}

/** My students → a student's attendance, for their teacher. */
export function ClassroomAttendanceScreen() {
  const t = useWords();
  return (
    <TeacherOnly>
      {() => (
        <ChosenRecord notFound={t('errorStudentProfileNotFound')}>
          {(id) => <OfClassroomStudent id={id} />}
        </ChosenRecord>
      )}
    </TeacherOnly>
  );
}

const PROFILE_ERRORS: ErrorWords = { NOT_FOUND: 'errorStudentProfileNotFound' };

function OfStudent({ id }: { id: string }) {
  return (
    <AttendanceOf
      query={useStudent(id)}
      errors={PROFILE_ERRORS}
      list={{ word: 'studentsTitle', href: '/school/students' }}
      profile={studentHref(id)}
    />
  );
}

function OfClassroomStudent({ id }: { id: string }) {
  return (
    <AttendanceOf
      query={useClassroomStudent(id)}
      errors={CLASSROOM_ERRORS}
      list={{ word: 'classroomTitle', href: '/school/my-students' }}
      profile={classroomStudentHref(id)}
    />
  );
}

/** Whose attendance it is, over their calendar. */
function AttendanceOf({
  query,
  errors,
  list,
  profile,
}: {
  query: UseQueryResult<{
    id: string;
    institutionId: string;
    firstName: string;
    lastName: string | null;
  }>;
  /** The codes that say the person may not see this student. */
  errors: ErrorWords;
  list: { word: WordKey; href: Route };
  profile: Route;
}) {
  const t = useWords();
  const refused = query.error instanceof ApiError && query.error.code in errors;
  const student = refused ? undefined : query.data;
  const name = student ? fullName(student) : t('studentProfileTitle');
  return (
    <>
      <PageHeader
        title={t('attendanceTitle')}
        meta={student ? <span className="block text-body wrap-anywhere">{name}</span> : undefined}
        breadcrumb={
          <Breadcrumbs
            label={t('webBreadcrumb')}
            items={[
              { label: t(list.word as 'retry'), href: list.href },
              { label: name, href: profile },
              { label: t('attendanceTitle') },
            ]}
          />
        }
      />
      {student ? (
        <div className="flex max-w-xl flex-col gap-4">
          <StudentCalendar studentId={student.id} institutionId={student.institutionId} />
        </div>
      ) : query.isError ? (
        <ReadFailed error={query.error} words={errors} onRetry={() => void query.refetch()} />
      ) : (
        <CardsSkeleton />
      )}
    </>
  );
}
