'use client';

import type { Route } from 'next';
import { useSearchParams } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { EmptyState } from '@/components/ui/empty-state';
import { ROLE } from '@/lib/auth/me';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { classroomStudentHref } from '../classroom/classroom-href';
import { InstitutionScope, useInstitutionGone } from '../institutions/institution-switcher';
import { ReadFailed } from '../read-failed';
import { SectionDay, type DayClass } from '../section-day';
import { StaffOnly } from '../setup-only';
import { studentHref } from '../students/student-href';
import { REGISTER_ERRORS } from './marks';
import { RegisterRoll } from './register-roll';
import { useAttendanceSections, useRegisterBusy } from './use-attendance';

/**
 * A section's register for a day (API design 10.10 to 10.12a), for Owners, Institution Admins and Teachers or Staff.
 * Owners and Admins mark at every Institution they reach; a Teacher at their own only, and reads it elsewhere.
 */
export function RegisterScreen() {
  const t = useWords();
  return (
    <StaffOnly>
      {({ roleCode, societyId, homeInstitutionId }) => {
        const admin = roleCode !== ROLE.teacherStaff;
        return (
          <>
            <PageHeader title={t('attendanceTitle')} />
            {/* The Institution, section and day are read from the address, which a static export only has in the
                browser. */}
            <Suspense fallback={<CardsSkeleton />}>
              <AtInstitution societyId={societyId}>
                {(institutionId) => (
                  <Register
                    institutionId={institutionId}
                    mayMark={admin || institutionId === homeInstitutionId}
                    mayVoid={admin}
                    // A Teacher has a page of their own for a student of the school.
                    studentHref={admin ? studentHref : classroomStudentHref}
                  />
                )}
              </AtInstitution>
            </Suspense>
          </>
        );
      }}
    </StaffOnly>
  );
}

/** The registers of one Institution: the one a link names, else the one the person is working in. */
function AtInstitution({
  societyId,
  children,
}: {
  societyId: string | null;
  children: (institutionId: string) => ReactNode;
}) {
  const asked = useSearchParams().get('institution');
  return (
    <InstitutionScope societyId={societyId} asked={asked}>
      {(institution) => children(institution.id)}
    </InstitutionScope>
  );
}

/** What the person may do with the registers of the Institution, and where a student's name takes them. */
interface Rights {
  mayMark: boolean;
  mayVoid: boolean;
  studentHref: (id: string) => Route;
}

function Register({ institutionId, ...rights }: Rights & { institutionId: string }) {
  const t = useWords();
  const sections = useAttendanceSections(institutionId);
  const gone = useInstitutionGone(sections.error);
  if (sections.isPending) return <CardsSkeleton />;
  if (!sections.data || gone) {
    return (
      <ReadFailed
        error={sections.error}
        words={gone ? undefined : REGISTER_ERRORS}
        notFound={t('errorInstitutionNotFound')}
        onRetry={() => void sections.refetch()}
      />
    );
  }
  const classes = sections.data.filter((schoolClass) => schoolClass.sections.length > 0);
  if (classes.length === 0) {
    return (
      <EmptyState title={t('attendanceNoSectionsTitle')} description={t('attendanceNoSectionsMessage')} />
    );
  }
  return (
    <Day
      classes={classes.map((schoolClass) => ({
        id: schoolClass.classId,
        name: schoolClass.className,
        sections: schoolClass.sections.map((section) => ({ id: section.id, name: section.displayName })),
      }))}
      {...rights}
    />
  );
}

/** The class, section and day, and the register they name. */
function Day({ classes, ...rights }: Rights & { classes: DayClass[] }) {
  const t = useWords();
  const busy = useRegisterBusy();
  return (
    <SectionDay
      classes={classes}
      busy={busy}
      words={{
        date: t('attendanceDate'),
        notFound: t('errorAttendanceNotFound'),
        future: t('errorAttendanceFuture'),
        outsideYear: t('errorAttendanceOutsideYear'),
        pickTitle: t('attendancePickTitle'),
        pickMessage: t('attendancePickMessage'),
      }}
    >
      {(sectionId, day) => (
        <RegisterRoll key={`${sectionId}:${day}`} sectionId={sectionId} day={day} {...rights} />
      )}
    </SectionDay>
  );
}
