'use client';

import { Button } from '@/components/ui/button';
import { KeyValueList } from '@/components/ui/key-value-list';
import { MoneyBreakdown } from '@/components/ui/money-breakdown';
import { StatusChip, type StatusTone } from '@/components/ui/status-chip';
import { formatSchoolDate } from '@/lib/format/date';
import { formatMoney, toPaise } from '@/lib/format/money';
import { useWords, type WordKey } from '@/words/words';
import { DetailCard } from '../details';
import type { Adjustment } from './adjust-dialogs';
import { PaymentChip } from './payment-chip';
import type { FeeAccount, InstalmentStatus } from './types';

/** Total Payable, Paid and Balance with the status. */
export function AccountSummary({ summary }: { summary: FeeAccount['summary'] }) {
  const t = useWords();
  return (
    <DetailCard title={t('feesSummaryTitle')}>
      <div className="flex flex-col items-start gap-3">
        <PaymentChip status={summary.paymentStatus} />
        <div className="self-stretch">
          <MoneyBreakdown
            label={t('feesSummaryTitle')}
            rows={[
              { label: t('feesTotalPayable'), amount: summary.totalPayableAmount },
              { label: t('feesPaidLabel'), amount: summary.paidAmount },
            ]}
            total={{ label: t('feesBalance'), amount: summary.balanceAmount }}
          />
        </div>
      </div>
    </DetailCard>
  );
}

const INSTALMENT_LOOKS: Record<InstalmentStatus, { word: WordKey; tone: StatusTone }> = {
  paid: { word: 'feesInstalmentPaid', tone: 'success' },
  partially_paid: { word: 'feesInstalmentPartiallyPaid', tone: 'warning' },
  overdue: { word: 'feesInstalmentOverdue', tone: 'error' },
  due: { word: 'feesInstalmentDueSoon', tone: 'info' },
  upcoming: { word: 'feesInstalmentUpcoming', tone: 'neutral' },
};

export function Instalments({
  instalments,
  onEdit,
}: {
  instalments: FeeAccount['instalments'];
  /** Absent for someone who changes no amounts. */
  onEdit?: () => void;
}) {
  const t = useWords();
  return (
    <DetailCard title={t('feesInstalmentsTitle')}>
      <ul className="flex flex-col divide-y divide-line-subtle">
        {instalments.map((instalment) => {
          const { word, tone } = INSTALMENT_LOOKS[instalment.status];
          // How far a part payment has got is said until the instalment is paid.
          const partly = Boolean(toPaise(instalment.amountPaid)) && instalment.status !== 'paid';
          return (
            <li key={instalment.instalmentNo} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                <h3 className="text-body font-semibold">
                  {t('feesInstalmentNumber', { number: instalment.instalmentNo })}
                </h3>
                <StatusChip tone={tone} label={t(word as 'errorGeneric')} />
              </div>
              <p className="flex flex-wrap justify-between gap-x-4 text-body">
                <span>{t('feesInstalmentDue', { date: formatSchoolDate(instalment.dueDate) })}</span>
                <span className="ml-auto tabular">{formatMoney(instalment.amountDue)}</span>
              </p>
              {partly ? (
                <p className="text-caption text-ink-secondary">
                  {t('feesInstalmentPaidOf', {
                    paid: formatMoney(instalment.amountPaid),
                    due: formatMoney(instalment.amountDue),
                  })}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>
      {onEdit ? (
        <div className="mt-3 flex justify-end">
          <Button variant="secondary" size="sm" onClick={onEdit}>
            {t('feesInstalmentsEdit')}
          </Button>
        </div>
      ) : null}
    </DetailCard>
  );
}

/** Each category with its base amount, the discounts and what is left of it, then the totals (PRD 8.3). */
export function AccountBreakdown({
  account,
  onChange,
}: {
  account: FeeAccount;
  /** Absent for someone who gives no discounts. */
  onChange?: (adjustment: Adjustment) => void;
}) {
  const t = useWords();
  const { breakdown, summary } = account;
  const concession = toPaise(breakdown.additionalConcessionAmount);
  return (
    <DetailCard title={t('feesBreakdownFullTitle')}>
      <div className="flex flex-col gap-4">
        <MoneyBreakdown
          label={t('feesBreakdownFullTitle')}
          rows={[
            ...breakdown.lines.map((line) => ({
              label: line.categoryName,
              amount: line.netAmount,
              note: [
                t('feesLineBase', { amount: formatMoney(line.baseAmount) }),
                toPaise(line.structureDiscountAmount)
                  ? t('feesLineStructureDiscount', { amount: formatMoney(line.structureDiscountAmount) })
                  : null,
                toPaise(line.studentDiscountAmount)
                  ? t('feesLineStudentDiscount', { amount: formatMoney(line.studentDiscountAmount) })
                  : null,
              ]
                .filter(Boolean)
                .join(' · '),
              action: onChange ? (
                <Button
                  variant="tertiary"
                  size="sm"
                  aria-label={t('feesLineDiscountEditLabel', { category: line.categoryName })}
                  onClick={() => onChange({ kind: 'line', line })}
                >
                  {t('feesLineDiscountEdit')}
                </Button>
              ) : null,
            })),
            {
              label: t('feesAdditionalDiscount'),
              amount: concession ? `-${breakdown.additionalConcessionAmount}` : '0.00',
              note: breakdown.concessionNote
                ? t('feesConcessionNote', { note: breakdown.concessionNote })
                : undefined,
              action:
                onChange && concession ? (
                  <Button variant="tertiary" size="sm" onClick={() => onChange({ kind: 'revert' })}>
                    {t('feesRevert')}
                  </Button>
                ) : null,
            },
          ]}
          total={{ label: t('feesTotalPayable'), amount: summary.totalPayableAmount }}
        />
        <KeyValueList
          items={[
            { label: t('feesBaseFee'), value: formatMoney(breakdown.baseAmount) },
            { label: t('feesCategoryDiscounts'), value: formatMoney(breakdown.categoryDiscountAmount) },
            { label: t('feesTotalPaid'), value: formatMoney(summary.paidAmount) },
            { label: t('feesBalance'), value: formatMoney(summary.balanceAmount) },
          ]}
        />
      </div>
    </DetailCard>
  );
}
