'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { FormDialog } from '@/components/shell/form-dialog';
import { DateField } from '@/components/ui/date-field';
import { Select } from '@/components/ui/select';
import { TextField } from '@/components/ui/text-field';
import { ApiError } from '@/lib/api/api-error';
import { formProblems } from '@/lib/api/field-errors';
import { halfTypedDates } from '@/lib/dom/half-typed';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import type { AcademicYear } from '../academic-years/types';
import { yearsKey } from '../academic-years/use-academic-years';
import { SaveRefused } from '../save-refused';
import { useSchoolToast } from '../toast';
import { useSchoolForm } from '../use-school-form';
import { EXAM_ERRORS, examFieldWords } from './errors';
import { EXAM_TYPES } from './exam-types';
import type { Exam } from './types';
import { useSaveExam } from './use-exams';

/** The fields a refusal can name; one that names anything else is said above the buttons. */
const FIELDS = new Set(['name', 'examType', 'startDate', 'endDate']);

/**
 * Adds an exam, or changes `exam` (EXM-02, EXM-03). `year` is the one it sits in, which bounds its days; without it
 * the server judges them, and a new exam joins the current year.
 */
export function ExamDialog({
  institutionId,
  exam,
  year,
  onClose,
}: {
  institutionId: string;
  exam?: Exam;
  year?: AcademicYear;
  onClose: () => void;
}) {
  const t = useWords();
  const toast = useSchoolToast();
  const save = useSaveExam(institutionId);
  const attempt = useGuardedWrite();
  const [fields, setFields] = useState(() => ({
    name: exam?.name ?? '',
    examType: exam ? String(exam.examType) : '',
    startDate: exam?.startDate ?? '',
    endDate: exam?.endDate ?? '',
  }));
  const { body, ...form } = useSchoolForm<HTMLDivElement>(save.error, examFieldWords);
  const queryClient = useQueryClient();

  /**
   * A year refused as deactivated is read again, so that it stops being offered. Only once the dialog is closed: read
   * at once, a year picked above would fall out and take the dialog and its words with it.
   */
  const close = () => {
    if (save.error instanceof ApiError && save.error.code === 'REFERENCE_INACTIVE') {
      void queryClient.invalidateQueries({ queryKey: yearsKey(institutionId) });
    }
    onClose();
  };

  const field = (key: keyof typeof fields) => ({
    name: key,
    value: fields[key],
    requiredMark: true,
    error: form.errorOf(key),
    onChange: (event: { target: { value: string } }) => {
      setFields((held) => ({ ...held, [key]: event.target.value }));
      form.edit(key);
    },
  });
  const days = { min: year?.startDate ?? '2000-01-01', max: year?.endDate ?? '2100-12-31' };

  const submit = () => {
    const name = fields.name.trim();
    const { examType, startDate, endDate } = fields;
    const required = (value: string) => !value && t('errorFieldRequired');
    const problems = formProblems({
      name: required(name),
      examType: required(examType),
      startDate: required(startDate),
      // `YYYY-MM-DD` sorts as the days do.
      endDate: required(endDate) || (!!startDate && endDate < startDate && t('errorExamEndOutside')),
      // A day typed in part has no value: it is said to be incomplete, not missing.
      ...halfTypedDates(body.current, t('webDateIncomplete')),
    });
    if (!form.accept(problems)) return;
    attempt(
      (settled) =>
        save.mutate(
          {
            exam,
            academicYearId: year?.id,
            fields: { name, examType: Number(examType), startDate, endDate },
          },
          settled,
        ),
      () => {
        onClose();
        toast(t('examSaved'));
      },
    );
  };

  return (
    <FormDialog
      title={exam ? t('examEditTitle') : t('examAddTitle')}
      description={year ? t('examYearNote', { year: year.name }) : undefined}
      submitLabel={t('examSave')}
      dismissLabel={t('cancel')}
      write={{ pending: save.isPending, error: null }}
      onClose={close}
      onSubmit={submit}
    >
      <div ref={body} className="flex flex-col gap-4">
        <TextField label={t('examName')} hint={t('examNameHelper')} maxLength={100} {...field('name')} />
        <Select
          label={t('examType')}
          placeholder={t('staffTeachingChoose')}
          options={EXAM_TYPES.map(({ code, word }) => ({ value: String(code), label: t(word) }))}
          {...field('examType')}
        />
        <DateField label={t('examStart')} {...days} {...field('startDate')} />
        <DateField label={t('examEnd')} {...days} {...field('endDate')} />
      </div>
      <SaveRefused error={form.error} fields={FIELDS} words={EXAM_ERRORS} onBackToList={close} />
    </FormDialog>
  );
}
