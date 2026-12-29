'use client';

import { useId, useState } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DataTable, type Column } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { StatusChip } from '@/components/ui/status-chip';
import { WholeDates } from '@/components/ui/whole-dates';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { formatSchoolDate } from '@/lib/format/date';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { InstitutionScope, useInstitutionGone } from '../institutions/institution-switcher';
import { ReadFailed } from '../read-failed';
import { RefreshFailed } from '../refresh-failed';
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
  const nameId = useId();
  // Where the keyboard goes when a change takes away the button that made it.
  const [addButton, keepFocus] = useFocusIfLost<HTMLButtonElement>();
  // What is open: the form, for a new year (`null`) or one of the list, or the question before deactivating one.
  const [editing, setEditing] = useState<AcademicYear | null | undefined>(undefined);
  const [leaving, setLeaving] = useState<AcademicYear | undefined>(undefined);
  const busy = makeCurrent.isPending || deactivate.isPending;
  const gone = useInstitutionGone(list.error);

  if (list.isPending) return <CardsSkeleton />;
  if (!list.data || gone) {
    return (
      <ReadFailed
        error={list.error}
        notFound={t('errorInstitutionNotFound')}
        onRetry={() => void list.refetch()}
      />
    );
  }

  // Another change starts: what was said of a refused "Make current" no longer holds.
  const open = (year: AcademicYear | null) => {
    makeCurrent.reset();
    setEditing(year);
  };

  const makeItCurrent = (year: AcademicYear) =>
    attempt(
      (settled) => makeCurrent.mutate(year, settled),
      () => {
        keepFocus();
        toast(t('academicYearMadeCurrent', { name: year.name }));
      },
    );

  const add = (
    <Button ref={addButton} onClick={() => open(null)}>
      {t('academicYearAdd')}
    </Button>
  );
  const columns: Column<AcademicYear>[] = [
    {
      key: 'name',
      header: t('academicYearName'),
      primary: true,
      cell: (year) => (
        <span className="flex min-w-0 flex-col items-start gap-1">
          <span className="flex flex-wrap items-center gap-2">
            <span id={`${nameId}-${year.id}`} className="font-medium wrap-anywhere">
              {year.name}
            </span>
            {year.isCurrent ? <StatusChip tone="success" label={t('academicYearCurrent')} /> : null}
          </span>
          {year.isCurrent ? (
            <span className="text-caption text-ink-secondary">{t('academicYearCurrentHint')}</span>
          ) : null}
        </span>
      ),
    },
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
    {
      key: 'actions',
      header: t('webActions'),
      align: 'end',
      cell: (year) => {
        const named = { 'aria-describedby': `${nameId}-${year.id}`, 'aria-disabled': busy || undefined };
        return (
          <span className="flex flex-wrap items-center justify-end gap-2">
            <Button variant="secondary" size="sm" {...named} onClick={() => open(year)}>
              {t('academicYearEdit')}
            </Button>
            {/* The current year cannot be deactivated: another is made current first. */}
            {year.isCurrent ? null : (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  {...named}
                  loading={makeCurrent.isPending && makeCurrent.variables.id === year.id}
                  onClick={() => makeItCurrent(year)}
                >
                  {t('academicYearMakeCurrent')}
                </Button>
                <Button
                  variant="tertiary"
                  size="sm"
                  {...named}
                  onClick={() => {
                    makeCurrent.reset();
                    deactivate.reset();
                    setLeaving(year);
                  }}
                >
                  {t('academicYearDeactivate')}
                </Button>
              </>
            )}
          </span>
        );
      },
    },
  ];

  return (
    <>
      {list.isError ? <RefreshFailed /> : null}
      {makeCurrent.isError ? <WriteFailed error={makeCurrent.error} words={YEAR_ERRORS} /> : null}
      {list.data.length > 0 ? <div>{add}</div> : null}
      <DataTable
        caption={t('academicYearsTitle')}
        columns={columns}
        rows={list.data}
        getRowId={(year) => year.id}
        empty={
          <EmptyState
            title={t('academicYearsEmptyTitle')}
            description={t('academicYearsEmptyMessage')}
            action={add}
          />
        }
      />
      {editing !== undefined ? (
        <AcademicYearDialog
          institutionId={institutionId}
          year={editing ?? undefined}
          onClose={() => {
            setEditing(undefined);
            keepFocus();
          }}
        />
      ) : null}
      {leaving ? (
        <ConfirmDialog
          open
          tone="danger"
          title={t('academicYearDeactivateTitle', { name: leaving.name })}
          consequence={t('academicYearDeactivateMessage')}
          confirmLabel={t('academicYearDeactivate')}
          cancelLabel={t('cancel')}
          loading={deactivate.isPending}
          onCancel={() => setLeaving(undefined)}
          onConfirm={() =>
            attempt(
              (settled) => deactivate.mutate(leaving, settled),
              () => {
                setLeaving(undefined);
                keepFocus();
                toast(t('academicYearDeactivated'));
              },
            )
          }
        >
          {deactivate.isError ? <WriteFailed error={deactivate.error} words={YEAR_ERRORS} /> : null}
        </ConfirmDialog>
      ) : null}
    </>
  );
}
