'use client';

import { useState } from 'react';
import { FormDialog } from '@/components/shell/form-dialog';
import { TextField } from '@/components/ui/text-field';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { SaveRefused } from '../save-refused';
import { useSchoolToast } from '../toast';
import { useSchoolForm } from '../use-school-form';
import { bandProblems } from './band-problems';
import { BAND_ERRORS, bandFieldWords } from './errors';
import type { GradeBand, GradeBandFields } from './types';
import { useSaveGradeBand } from './use-grade-bands';

/** The fields a refusal can name; one that names anything else is said above the buttons. */
const FIELDS = new Set(['name', 'minPercentage', 'maxPercentage', 'gradePoint', 'description']);

/** A percentage or a grade point being typed: up to three digits, a point and two decimals. */
const DECIMAL = /^\d{0,3}(\.\d{0,2})?$/;

/** Adds a grade band to the Institution, or changes `band` (GRD-02, GRD-03). */
export function GradeBandDialog({
  institutionId,
  band,
  onClose,
}: {
  institutionId: string;
  band?: GradeBand;
  onClose: () => void;
}) {
  const t = useWords();
  const toast = useSchoolToast();
  const save = useSaveGradeBand(institutionId);
  const attempt = useGuardedWrite();
  const [fields, setFields] = useState<GradeBandFields>(() => ({
    name: band?.name ?? '',
    minPercentage: band ? String(band.minPercentage) : '',
    maxPercentage: band ? String(band.maxPercentage) : '',
    gradePoint: band?.gradePoint?.toString() ?? '',
    description: band?.description ?? '',
  }));
  const { body, ...form } = useSchoolForm<HTMLDivElement>(save.error, bandFieldWords);

  const change = (key: keyof GradeBandFields, value: string) => {
    setFields((held) => ({ ...held, [key]: value }));
    form.edit(key);
  };
  const field = (key: keyof GradeBandFields) => ({
    value: fields[key],
    error: form.errorOf(key),
    onChange: (event: { target: { value: string } }) => change(key, event.target.value),
  });
  // A key that would make it something the API cannot take is not taken.
  const decimal = (key: 'minPercentage' | 'maxPercentage' | 'gradePoint') => ({
    ...field(key),
    inputMode: 'decimal' as const,
    onChange: (event: { target: { value: string } }) => {
      if (DECIMAL.test(event.target.value)) change(key, event.target.value);
    },
  });

  const submit = () => {
    if (!form.accept(bandProblems(t, fields))) return;
    attempt(
      (settled) => save.mutate({ band, fields }, settled),
      () => {
        onClose();
        toast(t('gradeBandSaved'));
      },
    );
  };

  return (
    <FormDialog
      title={band ? t('gradeBandEditTitle') : t('gradeBandAddTitle')}
      submitLabel={t('gradeBandSave')}
      dismissLabel={t('cancel')}
      write={{ pending: save.isPending, error: null }}
      onClose={onClose}
      onSubmit={submit}
    >
      <div ref={body} className="flex flex-col gap-4">
        <TextField
          label={t('gradeBandName')}
          hint={t('gradeBandNameHelper')}
          requiredMark
          maxLength={20}
          {...field('name')}
        />
        <TextField
          label={t('gradeBandMin')}
          hint={t('gradeBandRangeHelper')}
          requiredMark
          {...decimal('minPercentage')}
        />
        <TextField label={t('gradeBandMax')} requiredMark {...decimal('maxPercentage')} />
        <TextField
          label={t('gradeBandPointLabel')}
          hint={t('gradeBandPointHelper')}
          {...decimal('gradePoint')}
        />
        <TextField
          label={t('gradeBandDescription')}
          hint={t('gradeBandDescriptionHelper')}
          maxLength={100}
          {...field('description')}
        />
      </div>
      <SaveRefused error={form.error} fields={FIELDS} words={BAND_ERRORS} onBackToList={onClose} />
    </FormDialog>
  );
}
