'use client';

import { useState } from 'react';
import { FormDialog } from '@/components/shell/form-dialog';
import { TextField } from '@/components/ui/text-field';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { SaveRefused } from '../save-refused';
import { useSchoolToast } from '../toast';
import { useSchoolForm } from '../use-school-form';
import { YEAR_ERRORS } from './errors';
import type { AcademicYear, YearFields } from './types';
import { useSaveAcademicYear } from './use-academic-years';

/** The fields a refusal can name; one that names anything else is said above the buttons. */
const FIELDS = new Set(['name', 'startDate', 'endDate']);

/** Adds a year to the Institution, or changes `year` (AY-02, AY-03). */
export function AcademicYearDialog({
  institutionId,
  year,
  onClose,
}: {
  institutionId: string;
  year?: AcademicYear;
  onClose: () => void;
}) {
  const t = useWords();
  const toast = useSchoolToast();
  const save = useSaveAcademicYear(institutionId);
  const attempt = useGuardedWrite();
  const [fields, setFields] = useState<YearFields>(() => ({
    name: year?.name ?? '',
    startDate: year?.startDate ?? '',
    endDate: year?.endDate ?? '',
  }));
  // A taken name is said in the app's words; the rest keep the words the server gave.
  const { body, ...form } = useSchoolForm<HTMLDivElement>(save.error, { DUPLICATE: 'errorYearDuplicate' });

  const field = (key: keyof YearFields) => ({
    value: fields[key],
    error: form.errorOf(key),
    onChange: (event: { target: { value: string } }) => {
      setFields((held) => ({ ...held, [key]: event.target.value }));
      form.edit(key);
    },
  });
  const day = { type: 'date', min: '2000-01-01', max: '2100-12-31', requiredMark: true } as const;

  return (
    <FormDialog
      title={year ? t('academicYearEditTitle') : t('academicYearAddTitle')}
      submitLabel={t('academicYearSave')}
      dismissLabel={t('cancel')}
      write={{ pending: save.isPending, error: null }}
      onClose={onClose}
      onSubmit={() =>
        attempt(
          (settled) => save.mutate({ year, fields: { ...fields, name: fields.name.trim() } }, settled),
          () => {
            onClose();
            toast(t('academicYearSaved'));
          },
        )
      }
    >
      <div ref={body} className="flex flex-col gap-4">
        <TextField
          label={t('academicYearName')}
          hint={t('academicYearNameHelper')}
          requiredMark
          {...field('name')}
        />
        <TextField label={t('academicYearStart')} {...day} {...field('startDate')} />
        <TextField label={t('academicYearEnd')} {...day} {...field('endDate')} />
      </div>
      <SaveRefused error={form.error} fields={FIELDS} words={YEAR_ERRORS} onBackToList={onClose} />
    </FormDialog>
  );
}
