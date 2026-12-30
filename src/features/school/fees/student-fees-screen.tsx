'use client';

import { Suspense, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Select } from '@/components/ui/select';
import { ApiError } from '@/lib/api/api-error';
import { openDownload } from '@/lib/files/open-download';
import { toPaise } from '@/lib/format/money';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useUrlState } from '@/lib/hooks/use-url-state';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { ReadFailed } from '../read-failed';
import { RefreshFailed } from '../refresh-failed';
import { AdminStudentPage, TeacherStudentPage, type SubpageStudent } from '../students/student-subpage';
import { useSchoolToast } from '../toast';
import { WriteFailed } from '../write-failed';
import { AdjustDialog, type Adjustment } from './adjust-dialogs';
import { STUDENT_FEE_ERRORS } from './errors';
import { AccountBreakdown, AccountSummary, Instalments } from './fee-account-cards';
import { Receipts } from './fee-receipts';
import { PaymentDialog } from './payment-dialog';
import { ReceiptCancelDialog } from './receipt-cancel-dialog';
import type { FeeAccount, FeeReceipt, FeeYear } from './types';
import { useFeeAccount, useReceiptLink } from './use-fees';

const tab = (canManage: boolean) =>
  function FeesTab(student: SubpageStudent) {
    return (
      // The year in the address is read with `useSearchParams`, which needs this in a static export.
      <Suspense fallback={<CardsSkeleton />}>
        <Fees student={student} canManage={canManage} />
      </Suspense>
    );
  };

/** School setup → Students → a student's fees (FEE-07), for Owners and Institution Admins. */
export function StudentFeesScreen() {
  const t = useWords();
  return <AdminStudentPage title={t('feesTabTitle')}>{tab(true)}</AdminStudentPage>;
}

/** My students → a student's fees, which tells their teacher they are not theirs to see (PRD 8.3). */
export function ClassroomFeesScreen() {
  const t = useWords();
  return <TeacherStudentPage title={t('feesTabTitle')}>{tab(false)}</TeacherStudentPage>;
}

/** The fees of one academic year: the current one, or the one picked. */
function Fees({ student, canManage }: { student: SubpageStudent; canManage: boolean }) {
  const t = useWords();
  const [chosen, choose] = useUrlState('year', '');
  const query = useFeeAccount(student.institutionId, student.id, chosen);
  // Kept from the last read: the years stay to choose from while another year is read, and when it cannot be.
  const [years, setYears] = useState<FeeYear[]>([]);
  if (query.data && query.data.years !== years) setYears(query.data.years);
  const refused = query.error instanceof ApiError && query.error.code === 'FORBIDDEN';
  // A 404 with a year picked may be the year's: deleted since, or named by an old address. The current year is read
  // instead, which answers 404 itself for a student who is gone.
  const lost = chosen !== '' && query.error instanceof ApiError && query.error.status === 404;
  useEffect(() => {
    if (lost) choose('');
  }, [lost, choose]);
  const toast = useSchoolToast();
  // Each held as it was asked about, and over the account rather than in it: a read may bring another account, or
  // none, while the question is open or says why it was refused.
  const [paying, setPaying] = useState<FeeAccount>();
  const [leaving, setLeaving] = useState<FeeReceipt>();
  const [adjusting, setAdjusting] = useState<{ account: FeeAccount; adjustment: Adjustment }>();
  const [box, rescue] = useFocusIfLost<HTMLDivElement>();
  const cancelled = (message: string) => {
    setLeaving(undefined);
    rescue();
    toast(message);
  };
  const closeAdjusting = () => {
    setAdjusting(undefined);
    rescue();
  };
  const adjusted = (message: string) => {
    closeAdjusting();
    toast(message);
  };

  if (refused) return <EmptyState title={t('feesTabNotAuthorized')} />;
  const account = query.data?.account;
  const shown = account?.academicYearId ?? (chosen || (years.find((year) => year.isCurrent)?.id ?? ''));
  return (
    <div ref={box} tabIndex={-1} className="flex flex-col gap-4 rounded-md">
      {years.length > 1 ? (
        <Select
          label={t('feesFilterYear')}
          value={shown}
          placeholder={years.some((year) => year.id === shown) ? undefined : t('feesFormChoose')}
          options={years.map((year) => ({ value: year.id, label: year.name }))}
          onChange={(event) => choose(event.target.value)}
        />
      ) : null}
      {!query.data ? (
        query.isError && !lost ? (
          <ReadFailed
            error={query.error}
            words={STUDENT_FEE_ERRORS}
            onRetry={() => void query.refetch().then(rescue)}
          />
        ) : (
          <CardsSkeleton />
        )
      ) : (
        <>
          {query.isError ? <RefreshFailed /> : null}
          {account ? (
            // Another account starts with nothing said about a download of the last one.
            <Account
              key={account.id}
              account={account}
              onPay={canManage ? () => setPaying(account) : undefined}
              onCancel={canManage ? setLeaving : undefined}
              onAdjust={canManage ? (adjustment) => setAdjusting({ account, adjustment }) : undefined}
            />
          ) : (
            <EmptyState title={t('feesTabNoStructureTitle')} description={t('feesTabNoStructureMessage')} />
          )}
        </>
      )}
      {paying ? (
        <PaymentDialog
          // What is left to pay is as last read: someone else may have taken money since the dialog opened.
          account={account?.id === paying.id ? account : paying}
          institutionId={student.institutionId}
          onRecorded={(number) => {
            setPaying(undefined);
            rescue();
            toast(t('feesPaymentRecorded', { number }));
          }}
          onClose={() => {
            setPaying(undefined);
            rescue();
          }}
        />
      ) : null}
      {adjusting ? (
        <AdjustDialog
          {...adjusting}
          institutionId={student.institutionId}
          onSaved={() =>
            adjusted(t(adjusting.adjustment.kind === 'revert' ? 'feesRevertSaved' : 'feesAdjustSaved'))
          }
          onOutdated={() => adjusted(t('feesAdjustOutdated'))}
          onClose={closeAdjusting}
        />
      ) : null}
      {leaving ? (
        <ReceiptCancelDialog
          receipt={leaving}
          institutionId={student.institutionId}
          onCancelled={() => cancelled(t('feesCancelDone', { number: leaving.receiptNo }))}
          onAlreadyCancelled={() => cancelled(t('feesCancelAlready'))}
          onClose={() => {
            setLeaving(undefined);
            rescue();
          }}
        />
      ) : null}
    </div>
  );
}

/** The summary, the instalments, the receipts and the full breakdown, in the app's order. */
function Account({
  account,
  onPay,
  onCancel,
  onAdjust,
}: {
  account: FeeAccount;
  /** All absent for someone who only reads the fees. */
  onPay?: () => void;
  onCancel?: (receipt: FeeReceipt) => void;
  onAdjust?: (adjustment: Adjustment) => void;
}) {
  const t = useWords();
  const link = useReceiptLink();
  const guarded = useGuardedWrite();
  const download = (receipt: FeeReceipt) =>
    guarded<{ url: string }>(
      (settled) => link.mutate(receipt.id, settled),
      ({ url }) => openDownload(url),
    );
  return (
    <>
      {onPay || onAdjust ? (
        <div className="flex flex-wrap gap-2">
          {onPay && (toPaise(account.summary.balanceAmount) ?? 0n) > 0n ? (
            <Button onClick={onPay}>{t('feesRecordPayment')}</Button>
          ) : null}
          {onAdjust ? (
            <Button variant="secondary" onClick={() => onAdjust({ kind: 'concession' })}>
              {t('feesModify')}
            </Button>
          ) : null}
        </div>
      ) : null}
      <AccountSummary summary={account.summary} />
      <Instalments
        instalments={account.instalments}
        onEdit={onAdjust ? () => onAdjust({ kind: 'instalments' }) : undefined}
      />
      <Receipts
        receipts={account.receipts}
        opening={link.isPending ? link.variables : undefined}
        onDownload={download}
        onCancel={onCancel}
        failure={link.error ? <WriteFailed error={link.error} words={STUDENT_FEE_ERRORS} /> : null}
      />
      <AccountBreakdown account={account} onChange={onAdjust} />
    </>
  );
}
