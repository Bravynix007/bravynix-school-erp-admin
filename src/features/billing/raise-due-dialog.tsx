'use client';

import { useState } from 'react';
import { FormDialog, useServerErrors, type WriteState } from '@/components/shell/form-dialog';
import { InlineAlert } from '@/components/ui/inline-alert';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/api/api-error';
import { useIdempotencyKey } from '@/lib/api/idempotency';
import { formatCount } from '@/lib/format/count';
import { dueFormErrors, emptyDueForm, isRealDay, raiseBody, studentCountOf, type DueForm } from './due-form';
import { DUE_FIELD, DueFields, DuePreview, NoRateAlert } from './due-fields';
import { InstitutionPicker, type PickedInstitution } from './institution-picker';
import type { RaiseDueBody } from './types';
import { useDueQuote } from './use-dues';

function countHint(autoCount: number | undefined): string {
  if (autoCount === undefined) {
    return 'Filled in from the active students once the Institution and the period are chosen.';
  }
  if (autoCount === 0) {
    return 'This Institution has no active students, so type the count and say where it comes from.';
  }
  return `The Institution has ${formatCount(autoCount)} active ${autoCount === 1 ? 'student' : 'students'} now.`;
}

/**
 * PLT-26: raise a due for one Institution and a period. The quote (PLT-24) gives the rate in force on the first day
 * and the automatic student count. One Idempotency-Key belongs to one form: a retry of the same details sends it
 * again, so a lost answer cannot raise a second invoice, and changed details get a new one. Mounted only while open.
 */
export function RaiseDueDialog({
  institution: given,
  write,
  onSubmit,
  onEdit,
  onClose,
}: {
  /** The Institution the form was opened from; it cannot be changed. */
  institution?: PickedInstitution;
  write: WriteState;
  onSubmit: (body: RaiseDueBody, idempotencyKey: string) => void;
  /** A field was edited: the refusal was about the old details, so its banner goes too. */
  onEdit: () => void;
  onClose: () => void;
}) {
  const [institution, setInstitution] = useState<PickedInstitution | null>(given ?? null);
  const [form, setForm] = useState<DueForm>(emptyDueForm);
  const [typedCount, setTypedCount] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  /** The automatic count the form showed when it was last sent. */
  const [sentAgainst, setSentAgainst] = useState<number | undefined>(undefined);
  const server = useServerErrors(write.error);
  const keyForSend = useIdempotencyKey(write.error);

  const periodKnown =
    isRealDay(form.periodStart) && isRealDay(form.periodEnd) && form.periodEnd >= form.periodStart;
  const quote = useDueQuote(institution?.id ?? null, form.periodStart, form.periodEnd, periodKnown);
  const quoted = periodKnown ? quote.data : undefined;
  const autoCount = quoted?.studentCountAuto;
  const rate = quoted?.ratePerStudentAmount ?? null;
  const noRate = quoted !== undefined && rate === null;
  // The count is prefilled from the system only when the system has one, and never over what was typed.
  const shown: DueForm = {
    ...form,
    studentCount: typedCount || !autoCount ? form.studentCount : String(autoCount),
  };

  // A student joined or left between the quote and the send, and the quote has been read again (`useRaiseDue`).
  const countMoved =
    write.error instanceof ApiError &&
    write.error.code === 'NOTE_REQUIRED' &&
    sentAgainst !== undefined &&
    autoCount !== undefined &&
    autoCount !== sentAgainst;
  // An untyped count has followed the new one, so the note the server asked for is not wanted any more.
  const noteNotWanted = countMoved && !typedCount;

  const change = (key: keyof DueForm, value: string) => {
    server.edit(DUE_FIELD[key]);
    onEdit();
    if (key === 'studentCount') setTypedCount(true);
    setForm((current) => ({ ...current, [key]: value }));
  };

  return (
    <FormDialog
      title="Raise a due"
      description="The Society’s Owners are emailed when it is raised. It uses the rate in force on the first day of the period."
      submitLabel="Raise due"
      write={noteNotWanted ? { ...write, error: null } : write}
      onClose={onClose}
      onSubmit={() => {
        const found = dueFormErrors(shown, { autoCount, rate });
        if (institution === null) found.institutionId = 'Choose the Institution.';
        else if (noRate) found.periodStartDate = 'No rate is in force on this day.';
        setErrors(found);
        if (institution === null || Object.keys(found).length > 0) return;
        const body = raiseBody(institution.id, shown);
        setSentAgainst(autoCount);
        onSubmit(body, keyForSend());
      }}
    >
      <InstitutionPicker
        value={institution}
        onChange={setInstitution}
        locked={given !== undefined}
        error={errors.institutionId}
      />
      <DueFields
        form={shown}
        autoCount={autoCount}
        countHint={countHint(autoCount)}
        onChange={change}
        errorOf={(field) =>
          errors[field] ?? (field === 'studentCountNote' && noteNotWanted ? undefined : server.of(field))
        }
      />
      {countMoved ? (
        <InlineAlert tone="warning">
          The number of active students changed while this form was open. Check the count and the total, then
          raise the due again.
        </InlineAlert>
      ) : null}
      {institution !== null && periodKnown && quote.isPending ? <Skeleton className="h-24 w-full" /> : null}
      {institution !== null && periodKnown && quote.isError ? (
        <InlineAlert tone="warning">
          The rate and the student count could not be loaded. Change a date to try again.
        </InlineAlert>
      ) : null}
      {institution !== null && noRate ? (
        <NoRateAlert institutionId={institution.id} periodStart={form.periodStart} />
      ) : null}
      {rate !== null && studentCountOf(shown.studentCount) !== undefined ? (
        <DuePreview form={shown} rate={rate} />
      ) : null}
    </FormDialog>
  );
}
