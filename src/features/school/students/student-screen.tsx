'use client';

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
import { CardsSkeleton } from '../cards-skeleton';
import { ChosenRecord } from '../chosen-record';
import { useClasses } from '../classes/use-classes';
import { DetailCard, given, phoneText } from '../details';
import { fullName } from '../display-name';
import { usePlaceNames } from '../masters/use-masters';
import { PersonAvatar } from '../person-avatar';
import { genderName, relationName } from '../person-names';
import { ReadFailed } from '../read-failed';
import { RefreshFailed } from '../refresh-failed';
import { sectionName } from '../section-options';
import { useSections } from '../sections/use-sections';
import { SetupOnly } from '../setup-only';
import { editStudentHref } from './student-href';
import { StudentIdentity } from './student-identity';
import { StudentManage } from './student-manage';
import { StudentPhoto } from './student-photo';
import type { Guardian, Placement, Student } from './types';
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
  return <Profile student={query.data} stale={query.isError} />;
}

/** The class, section and roll number; the class and section are named once their lists are read. */
function Place({ institutionId, placement }: { institutionId: string; placement: Placement }) {
  const t = useWords();
  const schoolClass = useClasses(institutionId).data?.find((one) => one.id === placement.classId);
  const section = useSections(institutionId, placement.classId).data?.find(
    (one) => one.id === placement.sectionId,
  );
  const place = schoolClass && section ? sectionName(schoolClass.displayName, section.displayName) : null;
  return (
    <span className="block wrap-anywhere">
      {[place, t('studentsRoll', { roll: placement.rollNumber })].filter(Boolean).join(' · ')}
    </span>
  );
}

function Profile({
  student,
  stale,
}: {
  student: Student;
  /** Reading it again failed. */
  stale: boolean;
}) {
  const t = useWords();
  const name = fullName(student);
  const places = usePlaceNames(student.address);
  const { line1, line2, pincode } = student.address;
  const address = [line1, line2, places, pincode].filter(Boolean).join('\n');
  const contact = given([
    [t('studentContactEmail'), student.contactEmail],
    [t('personMobile'), phoneText(student.mobile)],
    [t('personAlternateNumber'), student.alternateNumber],
    [t('personFormAddress'), address ? <span className="whitespace-pre-line">{address}</span> : null],
  ]);
  const personal = given([
    [t('studentAdmissionDate'), student.admissionDate && formatSchoolDate(student.admissionDate)],
    [t('personGender'), genderName(t, student.gender)],
    [t('personDateOfBirth'), student.dateOfBirth && formatSchoolDate(student.dateOfBirth)],
    [t('personBloodGroup'), student.bloodGroup],
    [t('personNationality'), student.nationality],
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
        // A deactivated student cannot be edited (STU-04 is 404).
        actions={
          active ? (
            <LinkButton href={editStudentHref(student.id)}>{t('studentEditTitle')}</LinkButton>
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
              <Place institutionId={student.institutionId} placement={student.placement} />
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
        <DetailCard title={t('personFormContact')}>
          {contact.length > 0 ? (
            <KeyValueList items={contact} />
          ) : (
            <p className="text-body">{t('studentProfileNoContact')}</p>
          )}
        </DetailCard>
        <DetailCard title={t('studentFormGuardians')}>
          <ul className="flex flex-col divide-y divide-line-subtle">
            {student.guardians.map((guardian) => (
              <GuardianItem key={guardian.id} guardian={guardian} />
            ))}
          </ul>
        </DetailCard>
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

function GuardianItem({ guardian }: { guardian: Guardian }) {
  const t = useWords();
  const relation = relationName(t, guardian.relation);
  return (
    <li className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-body font-semibold wrap-anywhere">{fullName(guardian)}</h3>
        {guardian.isPrimary ? <StatusChip tone="info" label={t('studentGuardianPrimary')} wrap /> : null}
        {guardian.isEmergencyContact ? (
          <StatusChip tone="warning" label={t('studentGuardianEmergency')} wrap />
        ) : null}
        {relation ? <p className="w-full text-caption text-ink-secondary">{relation}</p> : null}
      </div>
      <KeyValueList
        items={given([
          [t('personMobile'), phoneText(guardian.phone)],
          [t('personAlternateNumber'), guardian.alternatePhone],
          [t('studentGuardianEmail'), guardian.email],
          [t('studentGuardianOccupation'), guardian.occupation],
        ])}
      />
    </li>
  );
}
