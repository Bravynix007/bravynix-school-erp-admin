'use client';

import { useState } from 'react';
import { FormDialog } from '@/components/shell/form-dialog';
import { KeyValueList } from '@/components/ui/key-value-list';
import { MoneyField } from '@/components/ui/money-field';
import { Textarea } from '@/components/ui/textarea';
import { ApiError } from '@/lib/api/api-error';
import { formProblems } from '@/lib/api/field-errors';
import { formatMoney, fromPaise, toPaise } from '@/lib/format/money';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { DeactivateDialog } from '../deactivate-dialog';
import type { ErrorWords } from '../errors';
import { SaveRefused } from '../save-refused';
import { useSchoolForm } from '../use-school-form';
import { FEE_ADJUST_ERRORS } from './errors';
import { feesApi } from './fees-api';
import { fitsAmount, typedPaise } from './form-values';
import type { FeeAccount, FeeLine } from './types';
import { useAdjustAccount } from './use-fees';

/** The longest a concession note may be (API design 10.19). */
const LONGEST_NOTE = 500;

/** Which change of a student's fees is being asked about. */
export type Adjustment =
  { kind: 'concession' } | { kind: 'revert' } | { kind: 'instalments' } | { kind: 'line'; line: FeeLine };

interface DialogProps {
  /** The account as it was when the change was begun: its version goes with the change. */
  account: FeeAccount;
  institutionId: string;
  onSaved: () => void;
  /** Someone else changed the fees first: they have been read again, and the change is to be begun anew. */
  onOutdated: () => void;
  onClose: () => void;
}

/** The changes an Owner or an Admin makes to one student's fees (FEE-08 to FEE-11, PRD 8.4). */
export function AdjustDialog({ adjustment, ...props }: DialogProps & { adjustment: Adjustment }) {
  if (adjustment.kind === 'concession') return <ConcessionDialog {...props} />;
  if (adjustment.kind === 'revert') return <RevertDialog {...props} />;
  if (adjustment.kind === 'instalments') return <InstalmentsDialog {...props} />;
  return <LineDiscountDialog {...props} line={adjustment.line} />;
}

/** One change at a time; an outdated one closes the dialog. */
function useAdjustment({ institutionId, onSaved, onOutdated }: DialogProps) {
  const write = useAdjustAccount(institutionId);
  const attempt = useGuardedWrite();
  const send = (change: () => Promise<FeeAccount>) =>
    attempt(
      (settled) =>
        write.mutate(change, {
          onSuccess: settled.onSuccess,
          onError: (error) => {
            settled.onError();
            if (error instanceof ApiError && error.code === 'VERSION_CONFLICT') onOutdated();
          },
        }),
      onSaved,
    );
  return { send, pending: write.isPending, error: write.error };
}

/** An amount of zero or more in paise, or nothing for anything else. */
function amountPaise(text: string): bigint | undefined {
  const paise = typedPaise(text);
  return paise === undefined || paise < 0n ? undefined : paise;
}

/** A discount left empty is none. */
const discountPaise = (text: string) => amountPaise(text === '' ? '0' : text);

/** Takes what is typed while it is short enough to be an amount. */
const taking = (set: (value: string) => void) => (value: string) => {
  if (fitsAmount(value)) set(value);
};

/** The amount a field opens with: nothing for no discount. */
const opening = (amount: string) => (toPaise(amount) ? amount : '');

const DISCOUNT_WORDS: ErrorWords = { DISCOUNT_EXCEEDS_TOTAL: 'errorFeeDiscountExceedsTotal' };

/** Modify Fees (FEE-08): the additional discount with its note, and the Total Payable it leaves. */
function ConcessionDialog(props: DialogProps) {
  const t = useWords();
  const { account, onClose } = props;
  const { breakdown } = account;
  const { send, pending, error } = useAdjustment(props);
  const [amount, setAmount] = useState(() => opening(breakdown.additionalConcessionAmount));
  const [note, setNote] = useState(breakdown.concessionNote ?? '');
  const { body, ...form } = useSchoolForm<HTMLDivElement>(error, DISCOUNT_WORDS);
  // The most the discount can be: what the categories leave to pay after their own discounts.
  const most = (toPaise(breakdown.baseAmount) ?? 0n) - (toPaise(breakdown.categoryDiscountAmount) ?? 0n);
  const typed = discountPaise(amount);
  const total = typed === undefined || typed > most ? undefined : most - typed;

  function submit() {
    const problems = formProblems({
      additionalConcessionAmount:
        (typed === undefined && t('feesProblemAmount')) ||
        (typed !== undefined && typed > most && t('feesProblemExceedsTotal')),
    });
    if (!form.accept(problems)) return;
    send(() =>
      feesApi.setConcession(account.id, {
        version: account.version,
        additionalConcessionAmount: fromPaise(typed!),
        // A replace: a note left out clears the one there was.
        concessionNote: note.trim() || undefined,
      }),
    );
  }

  return (
    <FormDialog
      title={t('feesModify')}
      description={t('feesModifyHint')}
      submitLabel={t('feesAdjustSave')}
      dismissLabel={t('cancel')}
      write={{ pending, error: null }}
      onClose={onClose}
      onSubmit={submit}
    >
      <div ref={body} className="flex flex-col gap-4">
        <KeyValueList
          items={[
            { label: t('feesBaseFee'), value: formatMoney(breakdown.baseAmount) },
            { label: t('feesCategoryDiscounts'), value: formatMoney(breakdown.categoryDiscountAmount) },
          ]}
        />
        <MoneyField
          label={t('feesAdditionalDiscountField')}
          value={amount}
          error={form.errorOf('additionalConcessionAmount')}
          onValueChange={taking((value) => {
            setAmount(value);
            form.edit('additionalConcessionAmount');
          })}
        />
        <Textarea
          label={t('feesConcessionNoteField')}
          rows={3}
          maxLength={LONGEST_NOTE}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
        <KeyValueList
          items={[
            {
              label: t('feesNewTotalPayable'),
              value: total === undefined ? '—' : formatMoney(fromPaise(total)),
            },
          ]}
        />
      </div>
      <SaveRefused
        error={form.error}
        fields={new Set(['additionalConcessionAmount'])}
        words={FEE_ADJUST_ERRORS}
      />
    </FormDialog>
  );
}

/** What this student alone is given off one category (FEE-10). */
function LineDiscountDialog({ line, ...props }: DialogProps & { line: FeeLine }) {
  const t = useWords();
  const { account, onClose } = props;
  const { send, pending, error } = useAdjustment(props);
  const [amount, setAmount] = useState(() => opening(line.studentDiscountAmount));
  const { body, ...form } = useSchoolForm<HTMLDivElement>(error, DISCOUNT_WORDS);
  // What the category costs after the structure's own discount. The server weighs the other discounts too.
  const most = (toPaise(line.baseAmount) ?? 0n) - (toPaise(line.structureDiscountAmount) ?? 0n);

  function submit() {
    const typed = discountPaise(amount);
    const problems = formProblems({
      discountAmount:
        (typed === undefined && t('feesProblemAmount')) ||
        (typed !== undefined && typed > most && t('feesProblemExceedsTotal')),
    });
    if (!form.accept(problems)) return;
    send(() =>
      feesApi.setLineDiscount(account.id, line.categoryId, {
        version: account.version,
        discountAmount: fromPaise(typed!),
      }),
    );
  }

  return (
    <FormDialog
      title={t('feesLineDiscountTitle', { category: line.categoryName })}
      submitLabel={t('feesAdjustSave')}
      dismissLabel={t('cancel')}
      write={{ pending, error: null }}
      onClose={onClose}
      onSubmit={submit}
    >
      <div ref={body} className="flex flex-col gap-4">
        <KeyValueList items={[{ label: line.categoryName, value: formatMoney(line.baseAmount) }]} />
        {toPaise(line.structureDiscountAmount) ? (
          <p className="text-caption text-ink-secondary">
            {t('feesLineStructureDiscount', { amount: formatMoney(line.structureDiscountAmount) })}
          </p>
        ) : null}
        <MoneyField
          label={t('feesLineDiscountField')}
          hint={t('feesLineDiscountMost', { amount: formatMoney(fromPaise(most)) })}
          value={amount}
          error={form.errorOf('discountAmount')}
          onValueChange={taking((value) => {
            setAmount(value);
            form.edit('discountAmount');
          })}
        />
      </div>
      <SaveRefused error={form.error} fields={new Set(['discountAmount'])} words={FEE_ADJUST_ERRORS} />
    </FormDialog>
  );
}

/** This student's instalment amounts, which must add up to the Total Payable (FEE-11). */
function InstalmentsDialog(props: DialogProps) {
  const t = useWords();
  const { account, onClose } = props;
  const { send, pending, error } = useAdjustment(props);
  const [amounts, setAmounts] = useState(() => account.instalments.map((one) => one.amountDue));
  const { body, ...form } = useSchoolForm<HTMLDivElement>(error);
  const typed = amounts.map(amountPaise);
  const invalid = typed.some((paise) => paise === undefined);
  const difference =
    (toPaise(account.summary.totalPayableAmount) ?? 0n) -
    typed.reduce<bigint>((sum, paise) => sum + (paise ?? 0n), 0n);
  const addsUp = !invalid && difference === 0n;

  return (
    <FormDialog
      title={t('feesInstalmentsEditTitle')}
      description={t('feesInstalmentsEditMessage')}
      submitLabel={t('feesAdjustSave')}
      dismissLabel={t('cancel')}
      submitDisabled={!addsUp}
      write={{ pending, error: null }}
      onClose={onClose}
      onSubmit={() =>
        send(() =>
          feesApi.setInstalments(account.id, {
            version: account.version,
            instalments: account.instalments.map(({ instalmentNo }, index) => ({
              instalmentNo,
              amountDue: fromPaise(typed[index]!),
            })),
          }),
        )
      }
    >
      <div ref={body} className="flex flex-col gap-4">
        <KeyValueList
          items={[{ label: t('feesTotalPayable'), value: formatMoney(account.summary.totalPayableAmount) }]}
        />
        {account.instalments.map(({ instalmentNo }, index) => (
          <MoneyField
            key={instalmentNo}
            label={t('feesInstalmentAmountField', { number: instalmentNo })}
            value={amounts[index]!}
            error={typed[index] === undefined ? t('feesProblemAmount') : undefined}
            onValueChange={taking((value) =>
              setAmounts((held) => held.map((one, at) => (at === index ? value : one))),
            )}
          />
        ))}
        <p role="status" className="text-body">
          {invalid
            ? t('feesProblemAmount')
            : difference === 0n
              ? t('feesInstalmentsAddUp')
              : difference > 0n
                ? t('feesInstalmentsLeft', { amount: formatMoney(fromPaise(difference)) })
                : t('feesInstalmentsOver', { amount: formatMoney(fromPaise(-difference)) })}
        </p>
      </div>
      <SaveRefused error={form.error} fields={new Set()} words={FEE_ADJUST_ERRORS} />
    </FormDialog>
  );
}

/** Takes the additional discount off, asking first (FEE-09). */
function RevertDialog(props: DialogProps) {
  const t = useWords();
  const { account, onClose } = props;
  const { send, pending, error } = useAdjustment(props);
  return (
    <DeactivateDialog
      title={t('feesRevertTitle')}
      consequence={t('feesRevertMessage')}
      confirmLabel={t('feesRevertConfirm')}
      pending={pending}
      error={error}
      words={FEE_ADJUST_ERRORS}
      onCancel={onClose}
      onConfirm={() => send(() => feesApi.revertConcession(account.id, account.version))}
    />
  );
}
