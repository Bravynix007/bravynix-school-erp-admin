'use client';

import { useState } from 'react';
import { FormDialog, useServerErrors, type WriteState } from '@/components/shell/form-dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { InlineAlert } from '@/components/ui/inline-alert';
import { TextField } from '@/components/ui/text-field';
import { formatCount } from '@/lib/format/count';
import { formatMoney } from '@/lib/format/money';
import { billForQuestions, costBasis, GST_PERCENT } from './ai-usage-rules';
import {
  capErrors,
  capFormOf,
  isChanged,
  MAX_CAP,
  settingsBody,
  type CapForm,
  typedNumber,
} from './cap-form';
import type { AiPlatformInfo, AiSettingsBody, AiUsageRow } from './types';

/**
 * PLT-47: the switch and the monthly cap of one Institution. A cap lower than this month's use stops the assistant for
 * the school at once, so the dialog says so before it is saved. Mounted only while open; the page keys it by the row's
 * `version`, so a Reload starts it again from the latest settings.
 */
export function AiSettingsDialog({
  row,
  platform,
  isThisMonth,
  write,
  onSubmit,
  onEdit,
  onClose,
}: {
  row: AiUsageRow;
  platform: AiPlatformInfo;
  /** The list shows this month; for an earlier month the figures are not what the cap is measured against. */
  isThisMonth: boolean;
  write: WriteState;
  onSubmit: (body: AiSettingsBody) => void;
  /** A field was edited: the refusal was about the old values, so its banner goes too. */
  onEdit: () => void;
  onClose: () => void;
}) {
  const [form, setForm] = useState<CapForm>(() => capFormOf(row));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const server = useServerErrors(write.error);
  const change = (patch: Partial<CapForm>, field?: string) => {
    if (field) server.edit(field);
    onEdit();
    setErrors({});
    setForm((current) => ({ ...current, ...patch }));
  };
  const cap = form.useDefault ? platform.defaultMonthlyQuestionCap : Number(form.cap);
  // A cap that can be saved: nothing is priced for one that is still empty, part of a question or over the limit.
  const capTyped = form.useDefault || (form.cap !== '' && Number.isInteger(cap) && cap <= MAX_CAP);
  const most = billForQuestions(capTyped ? cap : 0, row.costPerQuestionInr);
  const belowUse = isThisMonth && form.enabled && capTyped && cap <= row.questionsThisMonth;

  return (
    <FormDialog
      title={`AI settings for ${row.institutionName}`}
      description={`${row.societyName}. A change takes effect on the next question.`}
      submitLabel="Save"
      write={write}
      onClose={onClose}
      onSubmit={() => {
        const found = capErrors(form);
        setErrors(found);
        if (Object.keys(found).length > 0) return;
        if (!isChanged(row, form)) {
          onClose();
          return;
        }
        onSubmit(settingsBody(row, form));
      }}
    >
      <Checkbox
        label="AI assistant is on for this Institution"
        hint="Turn it off to stop the assistant for its students and parents at once."
        checked={form.enabled}
        onChange={(event) => change({ enabled: event.target.checked }, 'aiEnabled')}
      />
      <div className="flex flex-col gap-2">
        <Checkbox
          label={`Use the platform default (${formatCount(platform.defaultMonthlyQuestionCap)} questions a month)`}
          checked={form.useDefault}
          onChange={(event) => change({ useDefault: event.target.checked }, 'monthlyQuestionCap')}
        />
        {form.useDefault ? null : (
          <TextField
            label="Questions a month"
            inputMode="numeric"
            autoFocus
            requiredMark
            value={form.cap}
            onChange={(event) => change({ cap: typedNumber(event.target.value) }, 'monthlyQuestionCap')}
            error={errors.monthlyQuestionCap ?? server.of('monthlyQuestionCap')}
            hint="0 stops the assistant for this Institution. Each student also has a daily limit."
          />
        )}
        {form.enabled && capTyped ? (
          <p aria-live="polite" className="text-caption text-ink-secondary">
            At most about {formatMoney(most.total)} a month including GST for {formatCount(cap)} questions:{' '}
            {formatMoney(most.beforeGst)} plus {formatMoney(most.gst)} GST at {GST_PERCENT}%. An estimate at{' '}
            {costBasis(row.costFromOwnUse)}.
          </p>
        ) : null}
      </div>
      {belowUse ? (
        <InlineAlert tone="warning">
          This Institution has asked {formatCount(row.questionsThisMonth)} questions this month, so this cap
          stops the assistant for it now.
        </InlineAlert>
      ) : null}
    </FormDialog>
  );
}
