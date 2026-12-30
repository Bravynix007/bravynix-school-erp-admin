'use client';

import { Button } from '@/components/ui/button';
import { KeyValueList } from '@/components/ui/key-value-list';
import { LinkButton } from '@/components/ui/link-button';
import { MoneyBreakdown } from '@/components/ui/money-breakdown';
import { StatusChip } from '@/components/ui/status-chip';
import { formatSchoolDate } from '@/lib/format/date';
import { formatMoney, toPaise } from '@/lib/format/money';
import { useWords } from '@/words/words';
import { DetailCard } from '../details';
import { editFeeStructureHref } from './fee-href';
import { APPLY_TO, type FeeStructure } from './types';

/**
 * The Fees Breakdown card (PRD 8.1): each category with its amount and discount, the total, the instalments' due
 * dates, and Edit and Delete.
 */
export function StructureCard({
  structure,
  listQuery,
  onDelete,
}: {
  structure: FeeStructure;
  /** What the list is narrowed to, to come back to. */
  listQuery: string;
  onDelete: () => void;
}) {
  const t = useWords();
  return (
    <DetailCard title={t('feesBreakdownTitle')}>
      <div className="flex flex-col items-start gap-4">
        <StatusChip
          tone="info"
          label={
            structure.applyTo === APPLY_TO.wholeSection ? t('feesAppliesToSection') : t('feesAppliesToClass')
          }
        />
        <div className="self-stretch">
          <MoneyBreakdown
            label={t('feesBreakdownTitle')}
            rows={structure.categories.map((category) => ({
              label: category.categoryName,
              amount: category.amount,
              note: toPaise(category.discountAmount)
                ? t('feesCategoryDiscount', { amount: formatMoney(category.discountAmount) })
                : undefined,
            }))}
            total={{ label: t('feesTotalFees'), amount: structure.totalAmount }}
          />
        </div>
        {structure.instalments.length > 0 ? (
          <div className="self-stretch">
            <h3 className="mb-2 text-body font-semibold">{t('feesInstalmentsTitle')}</h3>
            <KeyValueList
              items={structure.instalments.map((instalment) => ({
                label: t('feesInstalmentNumber', { number: instalment.instalmentNo }),
                value: formatSchoolDate(instalment.dueDate),
              }))}
            />
          </div>
        ) : null}
        <div className="flex flex-wrap gap-2 self-end">
          <LinkButton
            variant="secondary"
            href={editFeeStructureHref(structure.institutionId, structure.id, listQuery)}
          >
            {t('feesEdit')}
          </LinkButton>
          <Button variant="tertiary" onClick={onDelete}>
            {t('feesDelete')}
          </Button>
        </div>
      </div>
    </DetailCard>
  );
}
