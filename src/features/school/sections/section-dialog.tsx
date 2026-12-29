'use client';

import { useEffect, useRef, useState } from 'react';
import { FormDialog } from '@/components/shell/form-dialog';
import { Select } from '@/components/ui/select';
import { TextField } from '@/components/ui/text-field';
import { formProblems } from '@/lib/api/field-errors';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { useMasterEntries } from '../masters/use-masters';
import { ReadFailed } from '../read-failed';
import { SaveRefused } from '../save-refused';
import { useSchoolToast } from '../toast';
import { useSchoolForm } from '../use-school-form';
import { OF_CLASS_ERRORS, SECTION_ERRORS, sectionFieldWords } from './errors';
import type { Section, SectionFields } from './types';
import { useSaveSection } from './use-sections';

/** The fields a refusal can name; one that names anything else is said above the buttons. */
const FIELDS = new Set(['predefinedSectionId', 'displayName', 'capacity']);
/** A section being edited keeps its predefined section, so that has no field. */
const EDIT_FIELDS = new Set(['displayName', 'capacity']);

/** The most a capacity can be (API design 10.4j). */
const MAX_CAPACITY = 32_767;

/** Adds a section to the class, or changes `section` (SEC-02, SEC-03). */
export function SectionDialog({
  institutionId,
  classId,
  section,
  taken,
  onClose,
}: {
  institutionId: string;
  classId: string;
  section?: Section;
  /** The predefined sections the class has already: a class cannot have one twice. */
  taken: ReadonlySet<string>;
  onClose: () => void;
}) {
  const t = useWords();
  const toast = useSchoolToast();
  const save = useSaveSection(institutionId, classId);
  const attempt = useGuardedWrite();
  // Adding starts from the sections the class does not have yet: nothing else is asked, and nothing sent, without one.
  const entries = useMasterEntries(section ? null : { type: 'predefined-sections' });
  // As they were when the form opened: one refused as taken stays chosen, with the reason under it.
  const [had] = useState(() => taken);
  const free = entries.data?.filter((entry) => !had.has(entry.id));
  const offered = free?.length ? free : null;
  const ready = section !== undefined || offered !== null;
  const [fields, setFields] = useState<SectionFields>(() => ({
    choiceId: '',
    displayName: section?.displayName ?? '',
    capacity: section?.capacity?.toString() ?? '',
  }));
  const { body, ...form } = useSchoolForm<HTMLDivElement>(save.error, sectionFieldWords);

  const change = (key: keyof SectionFields, value: string) => {
    setFields((held) => ({ ...held, [key]: value }));
    form.edit(key === 'choiceId' ? 'predefinedSectionId' : key);
  };

  const submit = () => {
    const capacity = Number(fields.capacity);
    const problems = formProblems({
      predefinedSectionId: !section && !fields.choiceId && t('sectionChooseOne'),
      displayName: section !== undefined && !fields.displayName.trim() && t('errorFieldRequired'),
      capacity:
        fields.capacity !== '' && (capacity < 1 || capacity > MAX_CAPACITY) && t('sectionCapacityInvalid'),
    });
    if (!form.accept(problems)) return;
    attempt(
      (settled) => save.mutate({ section, fields }, settled),
      () => {
        onClose();
        toast(t('sectionSaved'));
      },
    );
  };

  return (
    <FormDialog
      title={section ? t('sectionEditTitle') : t('sectionAddTitle')}
      submitLabel={t('sectionSave')}
      submitDisabled={!ready}
      dismissLabel={t('cancel')}
      write={{ pending: save.isPending, error: null }}
      onClose={onClose}
      onSubmit={submit}
    >
      <div ref={body} className="flex flex-col gap-4">
        {section ? (
          <div className="flex flex-col">
            <span className="text-label font-medium text-ink-secondary">{t('sectionPredefined')}</span>
            <span className="text-body font-semibold wrap-anywhere">{section.predefinedSection.name}</span>
          </div>
        ) : offered ? (
          <SectionPicker
            choices={offered}
            value={fields.choiceId}
            error={form.errorOf('predefinedSectionId')}
            onChoose={(id) => change('choiceId', id)}
          />
        ) : (
          <NoSections read={entries} />
        )}
        {ready ? (
          <>
            <TextField
              label={t('sectionDisplayName')}
              // Empty, a new section takes the predefined section's name.
              placeholder={section ? undefined : t('sectionDisplayNameHint')}
              requiredMark={section !== undefined}
              maxLength={30}
              value={fields.displayName}
              error={form.errorOf('displayName')}
              onChange={(event) => change('displayName', event.target.value)}
            />
            <TextField
              label={t('sectionCapacityLabel')}
              hint={t('sectionCapacityHelper')}
              inputMode="numeric"
              inputClassName="font-mono"
              value={fields.capacity}
              error={form.errorOf('capacity')}
              // A key that would make it no whole number is not taken.
              onChange={(event) => {
                if (/^\d{0,5}$/.test(event.target.value)) change('capacity', event.target.value);
              }}
            />
          </>
        ) : null}
      </div>
      <SaveRefused
        error={form.error}
        fields={section ? EDIT_FIELDS : FIELDS}
        words={section ? SECTION_ERRORS : OF_CLASS_ERRORS}
        onBackToList={onClose}
      />
    </FormDialog>
  );
}

/** Stands where the sections to pick from would: they are being read, could not be, or there are none left. */
function NoSections({ read }: { read: ReturnType<typeof useMasterEntries> }) {
  const t = useWords();
  if (read.isPending) return <CardsSkeleton />;
  if (!read.data) {
    return <ReadFailed error={read.error} onRetry={() => void read.refetch()} />;
  }
  return <p className="text-body">{t('sectionNoneLeft')}</p>;
}

/** The predefined sections the class does not have yet. */
function SectionPicker({
  choices,
  value,
  error,
  onChoose,
}: {
  choices: { id: string; name: string }[];
  value: string;
  error?: string;
  onChoose: (id: string) => void;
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
      label={t('sectionPredefined')}
      requiredMark
      placeholder={t('sectionChooseOne')}
      value={value}
      error={error}
      options={choices.map((entry) => ({ value: entry.id, label: entry.name }))}
      onChange={(event) => onChoose(event.target.value)}
    />
  );
}
