'use client';

import type { Route } from 'next';
import { useState, type FormEvent } from 'react';
import { TextField } from '@/components/ui/text-field';
import { Textarea } from '@/components/ui/textarea';
import { formProblems } from '@/lib/api/field-errors';
import { useWords } from '@/words/words';
import { FormEnd } from '../form-end';
import { FormSection } from '../form-section';
import { useSchoolForm } from '../use-school-form';
import { NOTE_ERRORS } from './errors';
import type { Note, NoteFields } from './types';

/** The longest title and text a note takes (API design NOTE-01). */
export const MAX_NOTE_TITLE = 255;
export const MAX_NOTE_CONTENT = 10_000;

const FIELDS: ReadonlySet<string> = new Set(['title', 'content']);

/** Adds a note, or changes `existing` (NOTE-02, NOTE-03). A title left empty is no title. */
export function NoteForm({
  existing,
  saving,
  error: saveError,
  onSave,
  cancelHref,
}: {
  existing?: Note;
  saving: boolean;
  /** The last save that failed. */
  error: unknown;
  onSave: (fields: NoteFields) => void;
  cancelHref: Route;
}) {
  const t = useWords();
  const [title, setTitle] = useState(existing?.title ?? '');
  const [content, setContent] = useState(existing?.content ?? '');
  const { body, ...form } = useSchoolForm<HTMLFormElement>(saveError);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    const problems = formProblems({ content: !content.trim() && t('errorFieldRequired') });
    if (!form.accept(problems)) return;
    onSave({ title: title.trim() || null, content: content.trim() });
  }

  return (
    <form ref={body} noValidate onSubmit={submit} className="flex max-w-3xl flex-col gap-4">
      <FormSection>
        <TextField
          label={t('noteFieldTitle')}
          maxLength={MAX_NOTE_TITLE}
          className="sm:col-span-2"
          value={title}
          error={form.errorOf('title')}
          onChange={(event) => {
            setTitle(event.target.value);
            form.edit('title');
          }}
        />
        <Textarea
          label={t('noteFieldContent')}
          requiredMark
          rows={10}
          maxLength={MAX_NOTE_CONTENT}
          className="sm:col-span-2"
          value={content}
          error={form.errorOf('content')}
          onChange={(event) => {
            setContent(event.target.value);
            form.edit('content');
          }}
        />
      </FormSection>
      <FormEnd
        error={form.error}
        shown={FIELDS}
        words={NOTE_ERRORS}
        cancelHref={cancelHref}
        saving={saving}
        notReady={false}
      />
    </form>
  );
}
