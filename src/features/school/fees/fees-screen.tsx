'use client';

import { useRouter } from 'next/navigation';
import { Suspense, useState } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import type { Column } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { FilterBar } from '@/components/ui/filter-bar';
import { LinkButton } from '@/components/ui/link-button';
import { Mono } from '@/components/ui/mono';
import { TabPanel, Tabs } from '@/components/ui/tabs';
import { formatMoney, toPaise } from '@/lib/format/money';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { useListControls, type ListControls } from '@/lib/hooks/use-list-controls';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useUrlState, useWrittenQuery } from '@/lib/hooks/use-url-state';
import { useWords, type WordKey } from '@/words/words';
import { useAcademicYears } from '../academic-years/use-academic-years';
import { CardsSkeleton } from '../cards-skeleton';
import { DeactivateDialog } from '../deactivate-dialog';
import { fullName } from '../display-name';
import { FeeTotals } from '../fee-totals';
import { InstitutionScope, useInstitutionGone } from '../institutions/institution-switcher';
import { PAGE_SIZE, PagedTable } from '../paged-table';
import { PersonNameCell } from '../person-name-cell';
import { ReadFailed, retryFailed } from '../read-failed';
import { RefreshFailed } from '../refresh-failed';
import { useSectionOptions } from '../section-options';
import { SetupOnly } from '../setup-only';
import { studentHref } from '../students/student-href';
import { useSchoolToast } from '../toast';
import { FEE_ERRORS } from './errors';
import { newFeeStructureHref } from './fee-href';
import { PaymentChip } from './payment-chip';
import { StructureCard } from './structure-card';
import {
  PAYMENT_STATUS,
  type FeeScope,
  type FeeStructure,
  type FeeStudent,
  type PaymentStatus,
} from './types';
import {
  useApplyingStructure,
  useDeleteStructure,
  useFeeStudents,
  useFeeSummary,
  useRereadChoices,
} from './use-fees';

/**
 * School setup → Manage Fees (PRD 8.1; FEE-01, FEE-05, FEE-06), for Owners and Institution Admins: the fees structure
 * of a class or section, what has been collected of it, and what each student has paid.
 */
export function FeesScreen() {
  const t = useWords();
  return (
    <SetupOnly>
      {(role) => (
        <>
          <PageHeader title={t('feesTitle')} meta={t('feesDetail')} />
          <InstitutionScope societyId={role.societyId}>
            {(institution) => (
              // `useSearchParams` needs a Suspense boundary in a static export.
              <Suspense fallback={<CardsSkeleton />}>
                <Fees institutionId={institution.id} />
              </Suspense>
            )}
          </InstitutionScope>
        </>
      )}
    </SetupOnly>
  );
}

/** The one the address names, while it is still offered; a list not read yet offers it for the moment. */
function offered(id: string, list: { id: string }[] | undefined): string {
  return list && !list.some((item) => item.id === id) ? '' : id;
}

function Fees({ institutionId }: { institutionId: string }) {
  const t = useWords();
  const listQuery = useWrittenQuery();
  const controls = useListControls('name');
  const [yearChosen, setYear] = useUrlState('year', '');
  const [classChosen, setClass] = useUrlState('class', '');
  const [sectionChosen, setSection] = useUrlState('section', '');
  // In the address with the page number, so that coming back shows the same students.
  const [tab, setTab] = useUrlState('status', '', (value) => STATUS_TABS.some((one) => one.value === value));
  // What Try again reads takes its button away with it.
  const [box, rescue] = useFocusIfLost<HTMLDivElement>();
  const years = useAcademicYears(institutionId);
  const options = useSectionOptions(institutionId);
  const reread = useRereadChoices(institutionId);
  const scope: FeeScope = {
    institutionId,
    academicYearId: offered(yearChosen, years.data),
    classId: offered(classChosen, options.ready ? options.classes : undefined),
    sectionId: offered(sectionChosen, options.ready ? options.sections : undefined),
  };

  const changeFilter = (change: (value: string) => void) => (value: string) => {
    change(value);
    // Another class's list starts at everyone.
    setTab('');
    controls.resetPage();
  };
  const named = (list: { id: string; name: string }[]) =>
    list.map((item) => ({ value: item.id, label: item.name }));
  const sectionsShown = options.sections.filter(
    (section) => !scope.classId || section.classId === scope.classId,
  );
  return (
    <div ref={box} tabIndex={-1} className="flex flex-col gap-4 rounded-md">
      <div className="flex flex-wrap gap-2">
        <LinkButton href={newFeeStructureHref(institutionId, listQuery)}>{t('feesAdd')}</LinkButton>
      </div>
      <FilterBar
        filters={[
          {
            key: 'year',
            label: t('feesFilterYear'),
            options: named(years.data ?? []),
            value: scope.academicYearId,
            onChange: changeFilter(setYear),
          },
          {
            key: 'class',
            label: t('feesFilterClass'),
            options: named(options.classes),
            value: scope.classId,
            onChange: changeFilter((value) => {
              setClass(value);
              // A section of another class does not belong to the class chosen.
              if (!options.sections.some((s) => s.id === scope.sectionId && s.classId === value)) {
                setSection('');
              }
            }),
          },
          {
            key: 'section',
            label: t('feesFilterSection'),
            options: named(sectionsShown),
            value: scope.sectionId,
            onChange: changeFilter((value) => {
              setSection(value);
              // Choosing a section also says its class, so the two never disagree.
              const of = options.sections.find((s) => s.id === value);
              if (of) setClass(of.classId);
            }),
          },
        ]}
        countLabel=""
        labels={{
          clear: t('feesFiltersClear'),
          applied: t('webAppliedFilters'),
          remove: (name, value) => t('webRemoveFilter', { filter: name, value }),
        }}
      />
      {(years.isError && !years.data) || options.error ? (
        <ReadFailed
          error={options.error ?? years.error}
          onRetry={() => void Promise.all([retryFailed([years]), options.retry()]).then(rescue)}
        />
      ) : null}
      {scope.classId ? (
        // Nothing of one class, such as a delete being asked about, is carried to another.
        <OfClass
          key={`${scope.academicYearId} ${scope.classId} ${scope.sectionId}`}
          scope={scope}
          // A year, class or section found gone leaves the filters only now, and may take this part with it.
          onDeleteDropped={(error) => void reread(error).then(rescue)}
          tab={tab}
          onTab={(value) => {
            setTab(value);
            controls.resetPage();
          }}
          controls={controls}
          listQuery={listQuery}
        />
      ) : (
        <EmptyState title={t('feesChooseClassTitle')} description={t('feesChooseClassMessage')} />
      )}
    </div>
  );
}

/** The statuses the list can be narrowed to, in the app's order; '' is everyone. */
const STATUS_TABS: { value: string; word: WordKey; status?: PaymentStatus }[] = [
  { value: '', word: 'feesStatusFilterAll' },
  { value: 'paid', word: 'feesStatusFilterPaid', status: PAYMENT_STATUS.fullyPaid },
  { value: 'partial', word: 'feesStatusFilterPartial', status: PAYMENT_STATUS.partiallyPaid },
  { value: 'due', word: 'feesStatusFilterDue', status: PAYMENT_STATUS.notPaid },
];

function OfClass({
  scope,
  onDeleteDropped,
  tab,
  onTab,
  controls,
  listQuery,
}: {
  scope: FeeScope;
  /** The question of a delete was closed without one, with what was refused of it, if anything was. */
  onDeleteDropped: (error: unknown) => void;
  /** The payment status the list is narrowed to, as in the address. */
  tab: string;
  onTab: (value: string) => void;
  controls: ListControls;
  listQuery: string;
}) {
  const t = useWords();
  const router = useRouter();
  const toast = useSchoolToast();
  const attempt = useGuardedWrite();
  const status = STATUS_TABS.find((one) => one.value === tab)?.status;
  const structure = useApplyingStructure(scope);
  const summary = useFeeSummary(scope, PAGE_SIZE);
  const students = useFeeStudents({ ...scope, page: controls.page, limit: PAGE_SIZE, paymentStatus: status });
  const remove = useDeleteStructure(scope.institutionId);
  // Held as it was asked about: a read may answer another, or none, while the question is open.
  const [leaving, setLeaving] = useState<FeeStructure>();
  // The card, and the button that asked, go with the structure: the keyboard stays on what took their place.
  const [box, rescue] = useFocusIfLost<HTMLDivElement>();

  const reads = [structure, summary];
  const failed = reads.find((read) => read.isError && read.data === undefined);
  useInstitutionGone(failed?.error);

  const body = () => {
    if (structure.data === undefined || !summary.data) {
      return failed ? (
        <ReadFailed
          error={failed.error}
          words={FEE_ERRORS}
          onRetry={() => void retryFailed(reads).then(rescue)}
        />
      ) : (
        <CardsSkeleton />
      );
    }
    const {
      paidAmount,
      pendingAmount,
      totalFeesAmount,
      studentCount,
      owingStudentCount: owing,
    } = summary.data;
    const total = toPaise(totalFeesAmount) ?? 0n;
    const table = (
      <Students
        list={students}
        controls={controls}
        narrowed={status !== undefined}
        onOpen={(id) => router.push(studentHref(id))}
      />
    );
    return (
      <>
        {/* Said once: the list says it itself when it is what could not be read again. */}
        {reads.some((read) => read.isError) && !(students.isError && students.data) ? (
          <RefreshFailed />
        ) : null}
        <FeeTotals
          collected={paidAmount}
          pending={pendingAmount}
          total={totalFeesAmount}
          percent={total > 0n ? (Number(toPaise(paidAmount) ?? 0n) * 100) / Number(total) : null}
          collectedLabel={t('feesTileCollected')}
          pendingLabel={t('feesTilePending')}
          pendingNote={owing > 0 ? t('feesOwing', { count: owing }) : undefined}
        />
        {structure.data ? (
          <StructureCard
            structure={structure.data}
            listQuery={listQuery}
            onDelete={() => {
              remove.reset();
              setLeaving(structure.data!);
            }}
          />
        ) : (
          <EmptyState title={t('feesNoStructureTitle')} description={t('feesNoStructureMessage')} />
        )}
        {studentCount > 0 ? (
          <div>
            <Tabs
              idPrefix="fee-status"
              label={t('feesTitle')}
              items={STATUS_TABS.map((one) => ({ value: one.value, label: t(one.word as 'errorGeneric') }))}
              value={tab}
              onChange={onTab}
            />
            {STATUS_TABS.map((one) => (
              <TabPanel key={one.value} idPrefix="fee-status" value={one.value} active={one.value === tab}>
                <div className="flex flex-col gap-3">
                  {one.value === '' ? (
                    <p className="text-caption text-ink-secondary">
                      {t('feesStudentCount', { count: studentCount })}
                    </p>
                  ) : null}
                  {table}
                </div>
              </TabPanel>
            ))}
          </div>
        ) : (
          table
        )}
      </>
    );
  };

  return (
    <div ref={box} tabIndex={-1} className="flex flex-col gap-4 rounded-md">
      {body()}
      {leaving ? (
        <DeactivateDialog
          title={t('feesDeleteTitle')}
          consequence={t('feesDeleteMessage')}
          confirmLabel={t('feesDeleteConfirm')}
          pending={remove.isPending}
          error={remove.error}
          words={FEE_ERRORS}
          onCancel={() => {
            setLeaving(undefined);
            rescue();
            onDeleteDropped(remove.error);
          }}
          onConfirm={() =>
            attempt(
              (settled) => remove.mutate(leaving.id, settled),
              () => {
                setLeaving(undefined);
                rescue();
                toast(t('feesDeleted'));
              },
            )
          }
        />
      ) : null}
    </div>
  );
}

function Students({
  list,
  controls,
  narrowed,
  onOpen,
}: {
  list: ReturnType<typeof useFeeStudents>;
  controls: ListControls;
  /** The list is of one payment status. */
  narrowed: boolean;
  onOpen: (id: string) => void;
}) {
  const t = useWords();
  const columns: Column<FeeStudent & { id: string }>[] = [
    {
      key: 'name',
      header: t('studentProfileTitle'),
      primary: true,
      cell: (student) => (
        <PersonNameCell name={fullName(student)} photoFileId={student.photoFileId} blocked={null} />
      ),
    },
    {
      key: 'section',
      header: t('feesFilterSection'),
      cell: (student) => <span className="wrap-anywhere">{student.sectionName ?? '—'}</span>,
    },
    {
      key: 'roll',
      header: t('studentRollNumber'),
      cell: (student) => <Mono className="wrap-anywhere">{student.rollNumber}</Mono>,
    },
    {
      key: 'admission',
      header: t('studentAdmissionNo'),
      cell: (student) =>
        student.admissionNo ? <Mono className="wrap-anywhere">{student.admissionNo}</Mono> : '—',
    },
    {
      key: 'fees',
      header: t('feesTabTitle'),
      align: 'end',
      cell: ({ account }) =>
        account ? (
          <span className="flex flex-col items-end gap-1">
            <span className="font-medium tabular">
              {account.paymentStatus === PAYMENT_STATUS.fullyPaid
                ? t('feesStudentPaid', { amount: formatMoney(account.paidAmount) })
                : t('feesStudentPending', { amount: formatMoney(account.balanceAmount) })}
            </span>
            <PaymentChip status={account.paymentStatus} />
          </span>
        ) : (
          t('feesStudentNoStructure')
        ),
    },
  ];
  return (
    <PagedTable
      list={list}
      controls={controls}
      caption={t('feesTitle')}
      columns={columns}
      errors={FEE_ERRORS}
      onOpen={onOpen}
      empty={
        // What is kept from the status before says nothing of the one being read.
        list.isPlaceholderData ? (
          <CardsSkeleton />
        ) : narrowed ? (
          <EmptyState title={t('feesStatusFilterNoneTitle')} description={t('feesStatusFilterNoneMessage')} />
        ) : (
          <EmptyState title={t('feesNoStudentsTitle')} description={t('feesNoStudentsMessage')} />
        )
      }
    />
  );
}
