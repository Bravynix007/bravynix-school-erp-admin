'use client';

import type { Route } from 'next';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { DateField } from '@/components/ui/date-field';
import { EmptyState } from '@/components/ui/empty-state';
import { InlineAlert } from '@/components/ui/inline-alert';
import { Select } from '@/components/ui/select';
import { ROLE } from '@/lib/auth/me';
import { addDays, todayIst } from '@/lib/format/date';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { useUrlState } from '@/lib/hooks/use-url-state';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { classroomStudentHref } from '../classroom/classroom-href';
import { InstitutionScope, useInstitutionGone } from '../institutions/institution-switcher';
import { ReadFailed } from '../read-failed';
import { StaffOnly } from '../setup-only';
import { studentHref } from '../students/student-href';
import { REGISTER_ERRORS } from './marks';
import { RegisterRoll } from './register-roll';
import type { AttendanceClass } from './types';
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
  return <Day classes={classes} {...rights} />;
}

/** The one there is, so that a school with one class and one section has nothing to choose. */
function only<T>(list: T[]): T | undefined {
  return list.length === 1 ? list[0] : undefined;
}

/** The first day that can be chosen: a year back, as far as the app's calendar goes. */
function yearBefore(day: string): string {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(Date.UTC(year! - 1, month! - 1, date!)).toISOString().slice(0, 10);
}

/** Whether the text is a day of the calendar, `YYYY-MM-DD`. */
function isDay(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && addDays(value, 0) === value;
}

/** The class, section and day, and the register they name. */
function Day({ classes, ...rights }: Rights & { classes: AttendanceClass[] }) {
  const t = useWords();
  const busy = useRegisterBusy();
  const today = todayIst();
  // A link to correct a day of an earlier year names one the date field would not otherwise reach.
  const named = useSearchParams().get('date');
  const [first] = useState(() => {
    const floor = yearBefore(today);
    return named && isDay(named) && named < floor ? named : floor;
  });
  const [day, setDay] = useUrlState(
    'date',
    today,
    (value) => isDay(value) && value >= first && value <= today,
  );
  const [sectionId, setSectionId] = useUrlState('section', '');
  const [picked, setPicked] = useState('');
  const holding = classes.find((one) => one.sections.some((section) => section.id === sectionId));
  // The section chosen is no longer listed: it was closed, or a link names one of an earlier year. Nothing is put in
  // its place by itself.
  const missing = sectionId !== '' && !holding;
  const schoolClass =
    classes.find((one) => one.classId === picked) ?? holding ?? (missing ? undefined : only(classes));
  const section = missing
    ? undefined
    : (schoolClass?.sections.find((one) => one.id === sectionId) ?? only(schoolClass?.sections ?? []));
  // The roll that had the keyboard goes with its section.
  const [page, rescue] = useFocusIfLost<HTMLDivElement>();
  const listed = useRef(false);
  useEffect(() => {
    if (missing && listed.current) rescue();
    listed.current = !missing;
  }, [missing, rescue]);
  const dayError =
    day === ''
      ? t('chooseDate')
      : day > today
        ? t('errorAttendanceFuture')
        : day < first
          ? t('errorAttendanceOutsideYear')
          : undefined;

  return (
    <div ref={page} tabIndex={-1} className="flex flex-col gap-4 rounded-md">
      {missing ? <InlineAlert tone="error">{t('errorAttendanceNotFound')}</InlineAlert> : null}
      <div className="grid items-start gap-4 md:grid-cols-3">
        <Select
          label={t('studentClass')}
          placeholder={t('classChooseOne')}
          value={schoolClass?.classId ?? ''}
          // No other choice is taken while a change is on its way: its answer belongs to the roll on screen.
          disabled={busy}
          onChange={(event) => {
            const chosen = classes.find((one) => one.classId === event.target.value);
            setPicked(event.target.value);
            // A class with one section has nothing more to choose; the address names it, to come back to.
            setSectionId(only(chosen?.sections ?? [])?.id ?? '');
          }}
          options={classes.map((one) => ({ value: one.classId, label: one.className }))}
        />
        <Select
          label={t('studentSection')}
          placeholder={t('sectionChooseOne')}
          value={section?.id ?? ''}
          disabled={busy || !schoolClass}
          onChange={(event) => setSectionId(event.target.value)}
          options={(schoolClass?.sections ?? []).map((one) => ({ value: one.id, label: one.displayName }))}
        />
        <DateField
          label={t('attendanceDate')}
          value={day}
          min={first}
          max={today}
          disabled={busy}
          error={dayError}
          onChange={(event) => setDay(event.target.value)}
        />
      </div>
      {!section ? (
        <EmptyState title={t('attendancePickTitle')} description={t('attendancePickMessage')} />
      ) : dayError ? null : (
        <RegisterRoll key={`${section.id}:${day}`} sectionId={section.id} day={day} {...rights} />
      )}
    </div>
  );
}
