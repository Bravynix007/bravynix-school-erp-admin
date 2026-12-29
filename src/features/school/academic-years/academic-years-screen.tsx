'use client';

import { PageHeader } from '@/components/shell/page-header';
import { Button } from '@/components/ui/button';
import { StatusChip } from '@/components/ui/status-chip';
import { WholeDates } from '@/components/ui/whole-dates';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { formatSchoolDate } from '@/lib/format/date';
import { useWords } from '@/words/words';
import { InstitutionScope } from '../institutions/institution-switcher';
import { RecordList } from '../record-list';
import { SetupOnly } from '../setup-only';
import { useSchoolToast } from '../toast';
import { WriteFailed } from '../write-failed';
import { AcademicYearDialog } from './academic-year-dialog';
import { YEAR_ERRORS } from './errors';
import type { AcademicYear } from './types';
import { useAcademicYears, useDeactivateYear, useMakeCurrentYear } from './use-academic-years';

/** School setup → Academic years (AY-01 to AY-05), for Owners and Institution Admins. */
export function AcademicYearsScreen() {
  const t = useWords();
  return (
    <SetupOnly>
      {(role) => (
        <>
          <PageHeader title={t('academicYearsTitle')} />
          <InstitutionScope societyId={role.societyId}>
            {(institution) => <Years institutionId={institution.id} />}
          </InstitutionScope>
        </>
      )}
    </SetupOnly>
  );
}

function Years({ institutionId }: { institutionId: string }) {
  const t = useWords();
  const toast = useSchoolToast();
  const list = useAcademicYears(institutionId);
  const makeCurrent = useMakeCurrentYear(institutionId);
  const deactivate = useDeactivateYear(institutionId);
  const attempt = useGuardedWrite();

  const makeItCurrent = (year: AcademicYear, keepFocus: () => void) =>
    attempt(
      (settled) => makeCurrent.mutate(year, settled),
      () => {
        keepFocus();
        toast(t('academicYearMadeCurrent', { name: year.name }));
      },
    );

  return (
    <RecordList
      list={list}
      ofInstitution
      errors={YEAR_ERRORS}
      caption={t('academicYearsTitle')}
      name={{
        header: t('academicYearName'),
        text: (year) => year.name,
        beside: (year) =>
          year.isCurrent ? <StatusChip tone="success" label={t('academicYearCurrent')} /> : null,
        below: (year) =>
          year.isCurrent ? (
            <span className="text-caption text-ink-secondary">{t('academicYearCurrentHint')}</span>
          ) : null,
      }}
      columns={[
        {
          key: 'dates',
          header: t('webDates'),
          cell: (year) => (
            // One element, so that a narrow screen's two columns keep the dates together.
            <span>
              <WholeDates
                text={t('academicYearDates', {
                  start: formatSchoolDate(year.startDate),
                  end: formatSchoolDate(year.endDate),
                })}
              />
            </span>
          ),
        },
      ]}
      empty={{ title: t('academicYearsEmptyTitle'), description: t('academicYearsEmptyMessage') }}
      notice={makeCurrent.isError ? <WriteFailed error={makeCurrent.error} words={YEAR_ERRORS} /> : null}
      addLabel={t('academicYearAdd')}
      editLabel={t('academicYearEdit')}
      form={(year, onClose) => (
        <AcademicYearDialog institutionId={institutionId} year={year} onClose={onClose} />
      )}
      deactivation={{
        label: t('academicYearDeactivate'),
        title: (year) => t('academicYearDeactivateTitle', { name: year.name }),
        consequence: t('academicYearDeactivateMessage'),
        done: () => t('academicYearDeactivated'),
        // The current year cannot be deactivated: another is made current first.
        allowed: (year) => !year.isCurrent,
        write: deactivate,
      }}
      busy={makeCurrent.isPending}
      actions={(year, named, keepFocus) =>
        year.isCurrent ? null : (
          <Button
            variant="secondary"
            size="sm"
            {...named}
            loading={makeCurrent.isPending && makeCurrent.variables.id === year.id}
            onClick={() => makeItCurrent(year, keepFocus)}
          >
            {t('academicYearMakeCurrent')}
          </Button>
        )
      }
      onStart={() => makeCurrent.reset()}
    />
  );
}
