'use client';

import { useState } from 'react';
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
        ) : (
          <SectionPicker
            taken={taken}
            value={fields.choiceId}
            error={form.errorOf('predefinedSectionId')}
            onChoose={(id) => change('choiceId', id)}
          />
        )}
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

/** The predefined sections the class does not have yet. */
function SectionPicker({
  taken,
  value,
  error,
  onChoose,
}: {
  taken: ReadonlySet<string>;
  value: string;
  error?: string;
  onChoose: (id: string) => void;
}) {
  const t = useWords();
  const entries = useMasterEntries({ type: 'predefined-sections' });
  // As they were when the form opened: one refused as taken stays chosen, with the reason under it.
  const [had] = useState(() => taken);
  if (entries.isPending) return <CardsSkeleton />;
  if (!entries.data) {
    return <ReadFailed error={entries.error} onRetry={() => void entries.refetch()} />;
  }
  const free = entries.data.filter((entry) => !had.has(entry.id));
  if (free.length === 0) return <p className="text-body">{t('sectionNoneLeft')}</p>;
  return (
    <Select
      label={t('sectionPredefined')}
      requiredMark
      placeholder={t('sectionChooseOne')}
      value={value}
      error={error}
      options={free.map((entry) => ({ value: entry.id, label: entry.name }))}
      onChange={(event) => onChoose(event.target.value)}
    />
  );
}
