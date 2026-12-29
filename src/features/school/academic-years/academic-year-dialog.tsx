'use client';

import { useState } from 'react';
import { FormDialog, useServerErrors } from '@/components/shell/form-dialog';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { ApiError } from '@/lib/api/api-error';
import { onlyFields } from '@/lib/api/field-errors';
import { useFocusRefused } from '@/lib/hooks/use-focus-refused';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { useSchoolToast } from '../toast';
import { WriteFailed } from '../write-failed';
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
  const server = useServerErrors(save.error);
  const body = useFocusRefused<HTMLDivElement>(save.error);

  const field = (key: keyof YearFields) => {
    const refusal = server.of(key);
    const code = save.error instanceof ApiError ? save.error.fieldError(key)?.code : undefined;
    return {
      value: fields[key],
      // A taken name is said in the app's words; the rest keep the words the server gave.
      error: refusal && code === 'DUPLICATE' ? t('errorYearDuplicate') : refusal,
      onChange: (event: { target: { value: string } }) => {
        setFields((held) => ({ ...held, [key]: event.target.value }));
        server.edit(key);
      },
    };
  };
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
      {save.error && !onlyFields(save.error, FIELDS) ? (
        <WriteFailed
          error={save.error}
          words={YEAR_ERRORS}
          action={
            // No endpoint reads one year, so a stale one is picked again from the list, which has been read again.
            save.error instanceof ApiError && save.error.code === 'VERSION_CONFLICT' ? (
              <Button variant="secondary" size="sm" onClick={onClose}>
                {t('backToList')}
              </Button>
            ) : undefined
          }
        />
      ) : null}
    </FormDialog>
  );
}
