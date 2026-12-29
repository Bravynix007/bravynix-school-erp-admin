'use client';

import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { useWords } from '@/words/words';
import { FormRow } from '../form-row';
import type { Bound } from '../person-fields';
import type { EducationValues } from './staff-values';

/** One degree of a staff member. */
export function EducationFields({
  number,
  field,
  onRemove,
  takeFocus,
}: {
  /** The row's place in the list, from 1. */
  number: number;
  field: (key: Exclude<keyof EducationValues, 'key'>) => Bound;
  onRemove: () => void;
  takeFocus: boolean;
}) {
  const t = useWords();
  const year = field('yearOfPassing');
  return (
    <FormRow title={t('staffEducationRow', { number })} takeFocus={takeFocus}>
      <TextField label={t('staffEducationDegree')} requiredMark {...field('degree')} />
      <TextField label={t('staffEducationQualification')} {...field('qualification')} />
      <TextField label={t('staffEducationSpecialization')} {...field('specialization')} />
      <TextField label={t('staffEducationSchool')} {...field('institutionName')} />
      <TextField
        label={t('staffEducationYear')}
        inputMode="numeric"
        maxLength={4}
        inputClassName="font-mono"
        {...year}
        // Only digits, as a year is written.
        onChange={(event) => year.onChange({ target: { value: event.target.value.replace(/\D/g, '') } })}
      />
      <div className="flex justify-end sm:col-span-2">
        <Button variant="tertiary" size="sm" onClick={onRemove}>
          {t('staffRemoveEducation', { number })}
        </Button>
      </div>
    </FormRow>
  );
}
