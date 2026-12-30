'use client';

import { IconCalendarCheck, IconTrophy, IconWallet } from '@tabler/icons-react';
import { PageHeader } from '@/components/shell/page-header';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { KeyValueList } from '@/components/ui/key-value-list';
import { ApiError } from '@/lib/api/api-error';
import { useMe } from '@/lib/auth/me';
import { useWords } from '@/words/words';
import { StarsSection } from '../achievements/stars-section';
import { NotifyButton } from '../announcements/notify-button';
import { AUDIENCE } from '../announcements/types';
import { CardsSkeleton } from '../cards-skeleton';
import { ChosenRecord } from '../chosen-record';
import { DetailCard, given, personalFacts } from '../details';
import { fullName } from '../display-name';
import { PersonAvatar } from '../person-avatar';
import { ReadFailed } from '../read-failed';
import { RecordLink } from '../record-link';
import { RefreshFailed } from '../refresh-failed';
import { TeacherOnly } from '../setup-only';
import { StudentPlace } from '../students/student-place';
import type { ClassroomStudent } from '../students/types';
import { useClassroomStudent } from '../students/use-students';
import { classroomAttendanceHref, classroomFeesHref, classroomResultsHref } from './classroom-href';
import { CLASSROOM_ERRORS } from './errors';

/** My students → one student (STU-03, ACH-01 to ACH-03): who they are, where they sit, and their stars. */
export function ClassroomStudentScreen() {
  const t = useWords();
  return (
    <TeacherOnly>
      {() => (
        <ChosenRecord notFound={t('errorStudentProfileNotFound')}>
          {(id) => <OneStudent id={id} />}
        </ChosenRecord>
      )}
    </TeacherOnly>
  );
}

function ClassroomTrail({ name }: { name: string }) {
  const t = useWords();
  return (
    <Breadcrumbs
      label={t('webBreadcrumb')}
      items={[{ label: t('classroomTitle'), href: '/school/my-students' }, { label: name }]}
    />
  );
}

function OneStudent({ id }: { id: string }) {
  const t = useWords();
  const query = useClassroomStudent(id);
  // One who is no longer the teacher's is not shown from what was read before.
  const gone = query.error instanceof ApiError && query.error.code in CLASSROOM_ERRORS;
  if (!query.data || gone) {
    return (
      <>
        <PageHeader
          title={t('studentProfileTitle')}
          breadcrumb={<ClassroomTrail name={t('studentProfileTitle')} />}
        />
        {query.isError ? (
          <ReadFailed error={query.error} words={CLASSROOM_ERRORS} onRetry={() => void query.refetch()} />
        ) : (
          <CardsSkeleton />
        )}
      </>
    );
  }
  return <Profile student={query.data} stale={query.isError} />;
}

function Profile({
  student,
  stale,
}: {
  student: ClassroomStudent;
  /** Reading it again failed. */
  stale: boolean;
}) {
  const t = useWords();
  const name = fullName(student);
  // The frame draws a page only once it knows who is signed in.
  const personId = useMe().data?.person.id;
  return (
    <>
      <PageHeader
        // The teacher sees the photo and does not change it: that is the Admin's (STU-04).
        leading={<PersonAvatar name={name} photoFileId={student.photoFileId} size="lg" />}
        actions={<NotifyButton target={{ audience: AUDIENCE.student, id: student.id, name }} />}
        title={name}
        breadcrumb={<ClassroomTrail name={name} />}
      />
      <div className="flex flex-col gap-4">
        {stale ? <RefreshFailed /> : null}
        <DetailCard>
          <KeyValueList
            items={given([
              [
                t('studentFormPlacement'),
                <StudentPlace
                  key="place"
                  institutionId={student.institutionId}
                  placement={student.placement}
                />,
              ],
              ...personalFacts(t, student),
            ])}
          />
        </DetailCard>
        <RecordLink
          href={classroomAttendanceHref(student.id)}
          icon={IconCalendarCheck}
          label={t('attendanceTitle')}
        />
        <RecordLink href={classroomResultsHref(student.id)} icon={IconTrophy} label={t('resultsTitle')} />
        <RecordLink href={classroomFeesHref(student.id)} icon={IconWallet} label={t('feesTabTitle')} />
        {personId ? <StarsSection studentId={student.id} personId={personId} /> : null}
      </div>
    </>
  );
}
