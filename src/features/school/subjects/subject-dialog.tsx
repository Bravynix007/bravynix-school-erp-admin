'use client';

import { useState } from 'react';
import { FormDialog } from '@/components/shell/form-dialog';
import { TextField } from '@/components/ui/text-field';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { SaveRefused } from '../save-refused';
import { useSchoolToast } from '../toast';
import { useSchoolForm } from '../use-school-form';
import { SUBJECT_ERRORS, subjectFieldWords } from './errors';
import type { Subject, SubjectFields } from './types';
import { useSaveSubject } from './use-subjects';

/** The fields a refusal can name; one that names anything else is said above the buttons. */
const FIELDS = new Set(['name', 'code']);

/** Adds a subject to the Society, or changes `subject` (SUB-02, SUB-03). */
export function SubjectDialog({ subject, onClose }: { subject?: Subject; onClose: () => void }) {
  const t = useWords();
  const toast = useSchoolToast();
  const save = useSaveSubject();
  const attempt = useGuardedWrite();
  const [fields, setFields] = useState<SubjectFields>(() => ({
    name: subject?.name ?? '',
    code: subject?.code ?? '',
  }));
  const { body, ...form } = useSchoolForm<HTMLDivElement>(save.error, subjectFieldWords);

  const field = (key: keyof SubjectFields) => ({
    value: fields[key],
    error: form.errorOf(key),
    onChange: (event: { target: { value: string } }) => {
      setFields((held) => ({ ...held, [key]: event.target.value }));
      form.edit(key);
    },
  });

  return (
    <FormDialog
      title={subject ? t('subjectEditTitle') : t('subjectAddTitle')}
      submitLabel={t('subjectSave')}
      dismissLabel={t('cancel')}
      write={{ pending: save.isPending, error: null }}
      onClose={onClose}
      onSubmit={() =>
        attempt(
          (settled) => save.mutate({ subject, fields }, settled),
          () => {
            onClose();
            toast(t('subjectSaved'));
          },
        )
      }
    >
      <div ref={body} className="flex flex-col gap-4">
        <TextField label={t('subjectName')} requiredMark {...field('name')} />
        <TextField label={t('subjectCode')} hint={t('subjectCodeHelper')} {...field('code')} />
      </div>
      <SaveRefused error={form.error} fields={FIELDS} words={SUBJECT_ERRORS} onBackToList={onClose} />
    </FormDialog>
  );
}
