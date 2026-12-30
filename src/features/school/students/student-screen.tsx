'use client';

import { IconCalendarCheck, IconTrophy, IconWallet } from '@tabler/icons-react';
import type { UseQueryResult } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { KeyValueList } from '@/components/ui/key-value-list';
import { LinkButton } from '@/components/ui/link-button';
import { StatusChip } from '@/components/ui/status-chip';
import { ApiError } from '@/lib/api/api-error';
import { formatSchoolDate } from '@/lib/format/date';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { useWords } from '@/words/words';
import { AccessCard } from '../access-card';
import { NotifyButton } from '../announcements/notify-button';
import { AUDIENCE } from '../announcements/types';
import { CardsSkeleton } from '../cards-skeleton';
import { ChosenRecord } from '../chosen-record';
import { DetailCard, given, personalFacts, phoneText } from '../details';
import { fullName } from '../display-name';
import { useAddressText } from '../masters/use-masters';
import { PersonAvatar } from '../person-avatar';
import { ReadFailed } from '../read-failed';
import { RecordLink } from '../record-link';
import { RefreshFailed } from '../refresh-failed';
import { SetupOnly } from '../setup-only';
import { StudentGuardians } from './student-guardians';
import { editStudentHref, studentAttendanceHref, studentFeesHref, studentResultsHref } from './student-href';
import { StudentIdentity } from './student-identity';
import { StudentManage } from './student-manage';
import { StudentPhoto } from './student-photo';
import { StudentPlace } from './student-place';
import type { Student } from './types';
import { useStudent, useStudentAccess } from './use-students';

/** School setup → Students → one student (STU-03), for Owners and Institution Admins. */
export function StudentScreen() {
  const t = useWords();
  return (
    <SetupOnly>
      {() => (
        <ChosenRecord notFound={t('errorStudentProfileNotFound')}>
          {(id) => <OneStudent id={id} />}
        </ChosenRecord>
      )}
    </SetupOnly>
  );
}

function StudentTrail({ name }: { name: string }) {
  const t = useWords();
  return (
    <Breadcrumbs
      label={t('webBreadcrumb')}
      items={[{ label: t('studentsTitle'), href: '/school/students' }, { label: name }]}
    />
  );
}

function OneStudent({ id }: { id: string }) {
  const t = useWords();
  const query = useStudent(id);
  // One that the person no longer reaches is not shown from what was read before.
  const gone = query.error instanceof ApiError && query.error.code === 'NOT_FOUND';
  if (!query.data || gone) {
    return (
      <>
        <PageHeader
          title={t('studentProfileTitle')}
          breadcrumb={<StudentTrail name={t('studentProfileTitle')} />}
        />
        {query.isError ? (
          <ReadFailed
            error={query.error}
            notFound={t('errorStudentProfileNotFound')}
            onRetry={() => void query.refetch()}
          />
        ) : (
          <CardsSkeleton />
        )}
      </>
    );
  }
  return <Profile student={query.data} stale={query.isError} readAgain={query.refetch} />;
}

function Profile({
  student,
  stale,
  readAgain,
}: {
  student: Student;
  /** Reading it again failed. */
  stale: boolean;
  readAgain: UseQueryResult<Student>['refetch'];
}) {
  const t = useWords();
  const name = fullName(student);
  const address = useAddressText(student.address);
  const contact = given([
    [t('studentContactEmail'), student.contactEmail],
    [t('personMobile'), phoneText(student.mobile)],
    [t('personAlternateNumber'), student.alternateNumber],
    [t('personFormAddress'), address ? <span className="whitespace-pre-line">{address}</span> : null],
  ]);
  const personal = given([
    [t('studentAdmissionDate'), student.admissionDate && formatSchoolDate(student.admissionDate)],
    ...personalFacts(t, student),
  ]);
  const active = student.status === 1;
  // What is done on the page can take away the button that did it.
  const [page, keepFocus] = useFocusIfLost<HTMLDivElement>();
  // Deactivated, here or by someone else: the cards with buttons go, and the keyboard with them.
  const wasActive = useRef(active);
  useEffect(() => {
    if (wasActive.current && !active) keepFocus();
    wasActive.current = active;
  }, [active, keepFocus]);
  return (
    <>
      <PageHeader
        // A deactivated student cannot be edited or told anything (STU-04 and ANN-01 are 404).
        actions={
          active ? (
            <>
              <NotifyButton target={{ audience: AUDIENCE.student, id: student.id, name }} />
              <LinkButton href={editStudentHref(student.id)}>{t('studentEditTitle')}</LinkButton>
            </>
          ) : undefined
        }
        // An active student's photo has a card of its own below, where it is changed.
        leading={
          active ? undefined : <PersonAvatar name={name} photoFileId={student.photoFileId} size="lg" />
        }
        title={name}
        breadcrumb={<StudentTrail name={name} />}
        status={
          active && !student.isBlocked ? undefined : (
            <>
              {active ? null : <StatusChip tone="neutral" label={t('studentProfileDeactivated')} />}
              {student.isBlocked ? <StatusChip tone="error" label={t('studentsBlocked')} /> : null}
            </>
          )
        }
        meta={
          <>
            {student.admissionNo ? (
              <span className="block wrap-anywhere">
                {t('studentsAdmissionId', { id: student.admissionNo })}
              </span>
            ) : null}
            {student.placement ? (
              <StudentPlace institutionId={student.institutionId} placement={student.placement} />
            ) : null}
          </>
        }
      />
      <div ref={page} tabIndex={-1} className="flex max-w-3xl flex-col gap-4 rounded-md">
        {stale ? <RefreshFailed /> : null}
        {active ? <StudentPhoto student={student} /> : null}
        {personal.length > 0 ? (
          <DetailCard>
            <KeyValueList items={personal} />
          </DetailCard>
        ) : null}
        <RecordLink
          href={studentAttendanceHref(student.id)}
          icon={IconCalendarCheck}
          label={t('attendanceTitle')}
        />
        <RecordLink href={studentResultsHref(student.id)} icon={IconTrophy} label={t('resultsTitle')} />
        <RecordLink href={studentFeesHref(student.id)} icon={IconWallet} label={t('feesTabTitle')} />
        <DetailCard title={t('personFormContact')}>
          {contact.length > 0 ? (
            <KeyValueList items={contact} />
          ) : (
            <p className="text-body">{t('studentProfileNoContact')}</p>
          )}
        </DetailCard>
        <StudentGuardians student={student} readAgain={readAgain} onClosed={keepFocus} />
        {/* A deactivated student's access and placement are not changed (STU-05 to STU-08 are 404). */}
        {active ? <StudentAccess student={student} /> : null}
        <StudentManage student={student} onClosed={keepFocus} />
        <StudentIdentity student={student} />
      </div>
    </>
  );
}

/** STU-06 and STU-07: the guardians' access to this child. */
function StudentAccess({ student }: { student: Student }) {
  const t = useWords();
  const change = useStudentAccess(student.id);
  const name = fullName(student);
  return (
    <AccessCard
      blocked={student.isBlocked}
      change={change}
      errors={{ INVALID_STATE: 'errorStudentAccessState', NOT_FOUND: 'errorStudentNotFound' }}
      words={{
        title: t('studentAccessTitle'),
        active: t('studentAccessActive'),
        blocked: t('studentAccessBlockedMessage'),
        blockAction: t('studentBlockAction'),
        unblockAction: t('studentUnblockAction'),
        blockTitle: t('studentBlockTitle', { name }),
        blockMessage: t('studentBlockMessage'),
        unblockTitle: t('studentUnblockTitle', { name }),
        unblockMessage: t('studentUnblockMessage'),
        blockDone: t('studentBlockDone', { name }),
        unblockDone: t('studentUnblockDone', { name }),
      }}
    />
  );
}
