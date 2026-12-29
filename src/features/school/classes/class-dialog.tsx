'use client';

import { useEffect, useRef, useState } from 'react';
import { FormDialog } from '@/components/shell/form-dialog';
import { Select } from '@/components/ui/select';
import { TextField } from '@/components/ui/text-field';
import { formProblems } from '@/lib/api/field-errors';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { ReadFailed } from '../read-failed';
import { SaveRefused } from '../save-refused';
import { useSchoolToast } from '../toast';
import { useSchoolForm } from '../use-school-form';
import { CLASS_ERRORS, classFieldWords } from './errors';
import { allowsStream, type ClassChoice, type ClassFields, type SchoolClass } from './types';
import { useClassChoices, useSaveClass } from './use-classes';

/** The fields a refusal can name; one that names anything else is said above the buttons. */
const FIELDS = new Set(['predefinedClassId', 'streamName', 'displayName', 'code']);
/** A class being edited keeps its predefined class and stream, so neither has a field. */
const EDIT_FIELDS = new Set(['displayName', 'code']);

/** Adds a class to the Institution, or changes `schoolClass` (CLS-02, CLS-04). */
export function ClassDialog({
  institutionId,
  schoolClass,
  onClose,
}: {
  institutionId: string;
  schoolClass?: SchoolClass;
  onClose: () => void;
}) {
  const t = useWords();
  const toast = useSchoolToast();
  const save = useSaveClass(institutionId);
  const attempt = useGuardedWrite();
  // Adding starts from the list of what can be added: nothing else is asked, and nothing sent, without one to pick.
  const choices = useClassChoices(institutionId, !schoolClass);
  const offered = choices.data?.length ? choices.data : null;
  const ready = schoolClass !== undefined || offered !== null;
  const [fields, setFields] = useState<ClassFields>(() => ({
    choiceId: '',
    streamName: '',
    displayName: schoolClass?.displayName ?? '',
    code: schoolClass?.code ?? '',
  }));
  const [choiceOffersStream, setChoiceOffersStream] = useState(false);
  const { body, ...form } = useSchoolForm<HTMLDivElement>(save.error, classFieldWords);

  const change = (key: keyof ClassFields, value: string) => {
    setFields((held) => ({ ...held, [key]: value }));
    form.edit(key === 'choiceId' ? 'predefinedClassId' : key);
  };
  const field = (key: 'streamName' | 'displayName' | 'code') => ({
    value: fields[key],
    error: form.errorOf(key),
    onChange: (event: { target: { value: string } }) => change(key, event.target.value),
  });

  const submit = () => {
    const problems = formProblems(
      schoolClass
        ? { displayName: !fields.displayName.trim() && t('errorFieldRequired') }
        : { predefinedClassId: !fields.choiceId && t('classChooseOne') },
    );
    if (!form.accept(problems)) return;
    attempt(
      (settled) =>
        save.mutate(
          {
            schoolClass,
            // A stream typed for a class that has none is not sent.
            fields: choiceOffersStream ? fields : { ...fields, streamName: '' },
          },
          settled,
        ),
      () => {
        onClose();
        toast(t('classSaved'));
      },
    );
  };

  return (
    <FormDialog
      title={schoolClass ? t('classEditTitle') : t('classAddTitle')}
      submitLabel={t('classSave')}
      submitDisabled={!ready}
      dismissLabel={t('cancel')}
      write={{ pending: save.isPending, error: null }}
      onClose={onClose}
      onSubmit={submit}
    >
      <div ref={body} className="flex flex-col gap-4">
        {schoolClass ? (
          <Summary schoolClass={schoolClass} />
        ) : offered ? (
          <ClassPicker
            choices={offered}
            value={fields.choiceId}
            error={form.errorOf('predefinedClassId')}
            onChoose={(id, stream) => {
              change('choiceId', id);
              setChoiceOffersStream(stream);
            }}
          />
        ) : (
          <NoChoices read={choices} />
        )}
        {ready ? (
          <>
            {choiceOffersStream ? (
              <TextField
                label={t('classStream')}
                hint={t('classStreamHelper')}
                maxLength={30}
                {...field('streamName')}
              />
            ) : null}
            <TextField
              label={t('classDisplayName')}
              // Empty, a new class takes the predefined class's name and its stream.
              placeholder={schoolClass ? undefined : t('classDisplayNameHint')}
              requiredMark={schoolClass !== undefined}
              maxLength={60}
              {...field('displayName')}
            />
            <TextField label={t('classCode')} hint={t('classCodeHelper')} maxLength={50} {...field('code')} />
          </>
        ) : null}
      </div>
      <SaveRefused
        error={form.error}
        fields={schoolClass ? EDIT_FIELDS : FIELDS}
        words={CLASS_ERRORS}
        onBackToList={onClose}
      />
    </FormDialog>
  );
}

/** Which predefined class, and stream, the class being edited is. */
function Summary({ schoolClass }: { schoolClass: SchoolClass }) {
  const t = useWords();
  return (
    <div className="flex flex-col">
      <span className="text-label font-medium text-ink-secondary">{t('classPredefined')}</span>
      <span className="text-body font-semibold wrap-anywhere">
        {[schoolClass.predefinedClass.name, schoolClass.streamName].filter(Boolean).join(' ')}
      </span>
      <span className="text-caption wrap-anywhere text-ink-secondary">{schoolClass.category.name}</span>
    </div>
  );
}

/** Stands where the classes to pick from would: they are being read, could not be, or there are none. */
function NoChoices({ read }: { read: ReturnType<typeof useClassChoices> }) {
  const t = useWords();
  if (read.isPending) return <CardsSkeleton />;
  if (!read.data) {
    return (
      <ReadFailed
        error={read.error}
        notFound={t('errorInstitutionNotFound')}
        onRetry={() => void read.refetch()}
      />
    );
  }
  return <p className="text-body">{t('classBulkNone')}</p>;
}

/** The predefined classes the Institution can add, under their categories. */
function ClassPicker({
  choices,
  value,
  error,
  onChoose,
}: {
  choices: ClassChoice[];
  value: string;
  error?: string;
  onChoose: (id: string, offersStream: boolean) => void;
}) {
  const t = useWords();
  const select = useRef<HTMLSelectElement>(null);
  // The list can arrive after the dialog has opened, with the keyboard already on Cancel.
  useEffect(() => {
    select.current?.focus();
  }, []);
  return (
    <Select
      ref={select}
      label={t('classPredefined')}
      requiredMark
      placeholder={t('classChooseOne')}
      value={value}
      error={error}
      options={choices.map((choice) => ({
        value: choice.id,
        label: choice.name,
        group: choice.category.name,
      }))}
      onChange={(event) => {
        const chosen = choices.find((choice) => choice.id === event.target.value);
        onChoose(event.target.value, chosen !== undefined && allowsStream(chosen));
      }}
    />
  );
}
