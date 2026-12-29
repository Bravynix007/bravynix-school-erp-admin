'use client';

import { useState } from 'react';
import { FormDialog } from '@/components/shell/form-dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { TextField } from '@/components/ui/text-field';
import { formProblems } from '@/lib/api/field-errors';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { SaveRefused } from '../save-refused';
import { useSchoolToast } from '../toast';
import { useSchoolForm } from '../use-school-form';
import { SLOT_ERRORS, SLOT_FIELD_ERRORS } from './errors';
import type { TimeSlot, TimeSlotFields } from './types';
import { useSaveTimeSlot } from './use-time-slots';

/** The fields a refusal can name; one that names anything else is said above the buttons. */
const FIELDS = new Set(['periodNo', 'label', 'startTime', 'endTime']);

/** Adds a period to the current year of the Institution, or changes `slot` (TTS-02, TTS-03). */
export function TimeSlotDialog({
  institutionId,
  slot,
  onClose,
}: {
  institutionId: string;
  slot?: TimeSlot;
  onClose: () => void;
}) {
  const t = useWords();
  const toast = useSchoolToast();
  const save = useSaveTimeSlot(institutionId);
  const attempt = useGuardedWrite();
  const [fields, setFields] = useState<TimeSlotFields>(() => ({
    periodNo: slot ? String(slot.periodNo) : '',
    label: slot?.label ?? '',
    startTime: slot?.startTime ?? '',
    endTime: slot?.endTime ?? '',
    isBreak: slot?.isBreak ?? false,
  }));
  const { body, ...form } = useSchoolForm<HTMLDivElement>(save.error, SLOT_FIELD_ERRORS);

  const change = (key: 'periodNo' | 'label' | 'startTime' | 'endTime', value: string) => {
    setFields((held) => ({ ...held, [key]: value }));
    form.edit(key);
  };
  const field = (key: 'periodNo' | 'label' | 'startTime' | 'endTime') => ({
    value: fields[key],
    error: form.errorOf(key),
    onChange: (event: { target: { value: string } }) => change(key, event.target.value),
  });

  const submit = () => {
    const missing = (value: string) => value === '' && t('errorFieldRequired');
    const complete = form.accept(
      formProblems({
        periodNo: missing(fields.periodNo),
        startTime: missing(fields.startTime),
        endTime: missing(fields.endTime),
      }),
    );
    if (!complete) return;
    attempt(
      (settled) => save.mutate({ slot, fields }, settled),
      () => {
        onClose();
        toast(t('timeSlotSaved'));
      },
    );
  };

  return (
    <FormDialog
      title={slot ? t('timeSlotEditTitle') : t('timeSlotAddTitle')}
      submitLabel={t('timeSlotSave')}
      dismissLabel={t('cancel')}
      write={{ pending: save.isPending, error: null }}
      onClose={onClose}
      onSubmit={submit}
    >
      <div ref={body} className="flex flex-col gap-4">
        <TextField
          label={t('timeSlotNumber')}
          // The number is fixed once the period is added.
          readOnly={slot !== undefined}
          requiredMark={slot === undefined}
          hint={slot ? undefined : t('timeSlotNumberHelper')}
          inputMode="numeric"
          maxLength={2}
          {...field('periodNo')}
          // Digits only, as in the app.
          onChange={(event) => change('periodNo', event.target.value.replace(/\D/g, ''))}
        />
        <TextField
          label={t('timeSlotLabel')}
          hint={t('timeSlotLabelHelper')}
          maxLength={100}
          {...field('label')}
        />
        <TextField label={t('timeSlotStart')} type="time" requiredMark {...field('startTime')} />
        <TextField label={t('timeSlotEnd')} type="time" requiredMark {...field('endTime')} />
        <Checkbox
          label={t('timeSlotBreak')}
          hint={t('timeSlotBreakHelper')}
          checked={fields.isBreak}
          // Whether it is a break is fixed once the period is added.
          disabled={slot !== undefined}
          onChange={(event) => {
            const isBreak = event.target.checked;
            setFields((held) => ({ ...held, isBreak }));
          }}
        />
      </div>
      <SaveRefused error={form.error} fields={FIELDS} words={SLOT_ERRORS} onBackToList={onClose} />
    </FormDialog>
  );
}
