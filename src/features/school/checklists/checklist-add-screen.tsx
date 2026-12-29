'use client';

import { IconX } from '@tabler/icons-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { formProblems } from '@/lib/api/field-errors';
import { useOneAtATime } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { FormEnd } from '../form-end';
import { AddRow } from '../form-row';
import { FormSection } from '../form-section';
import { useSchoolToast } from '../toast';
import { useFormRows } from '../use-form-rows';
import { useSchoolForm } from '../use-school-form';
import { checklistFieldWords, CHECKLIST_ERRORS } from './errors';
import { MAX_CHECKLIST_TITLE, MAX_POINT, MAX_POINTS } from './limits';
import { useAddChecklist } from './use-checklists';

const FIELDS: ReadonlySet<string> = new Set(['title', 'items']);

/** My Checklists → New checklist (CHK-02): a title and its points, one field each. A blank point is left out. */
export function ChecklistAddScreen() {
  const t = useWords();
  const router = useRouter();
  const toast = useSchoolToast();
  const save = useAddChecklist();
  const oneAtATime = useOneAtATime();
  const [title, setTitle] = useState('');
  const [rows, setRows] = useState([{ key: 0, text: '' }]);
  const { body, ...form } = useSchoolForm<HTMLFormElement>(save.error, checklistFieldWords);
  const [points, addPoint] = useFormRows({ list: 'items', rows, onChange: setRows, form });

  function submit(event: FormEvent) {
    event.preventDefault();
    if (save.isPending) return;
    const items = rows.map((row) => row.text.trim()).filter(Boolean);
    const problems = formProblems({
      title: !title.trim() && t('errorFieldRequired'),
      items: items.length === 0 && t('checklistNeedsPoint'),
    });
    if (!form.accept(problems)) return;
    oneAtATime((release) =>
      save.mutate(
        { title: title.trim(), items },
        {
          onSuccess: () => {
            toast(t('checklistSaved'));
            router.replace('/school/checklists');
          },
          onError: release,
        },
      ),
    );
  }

  return (
    <>
      <PageHeader
        title={t('checklistAddTitle')}
        breadcrumb={
          <Breadcrumbs
            label={t('webBreadcrumb')}
            items={[
              { label: t('checklistsTitle'), href: '/school/checklists' },
              { label: t('checklistAddTitle') },
            ]}
          />
        }
      />
      <form ref={body} noValidate onSubmit={submit} className="flex max-w-3xl flex-col gap-4">
        <FormSection>
          <TextField
            label={t('checklistFieldTitle')}
            requiredMark
            maxLength={MAX_CHECKLIST_TITLE}
            className="sm:col-span-2"
            value={title}
            error={form.errorOf('title')}
            onChange={(event) => {
              setTitle(event.target.value);
              form.edit('title');
            }}
          />
          {rows.map((row, index) => (
            <div key={row.key} className="flex items-start gap-2 sm:col-span-2">
              <TextField
                label={t('checklistPointN', { number: index + 1 })}
                autoFocus={row.key === points.added}
                maxLength={MAX_POINT}
                className="min-w-0 flex-1"
                value={row.text}
                // What is wrong with the points together is said under the first, which the keyboard then goes to.
                error={index === 0 ? form.errorOf('items') : undefined}
                onChange={(event) => {
                  points.change(row.key, { text: event.target.value });
                  form.edit('items');
                }}
              />
              {rows.length > 1 ? (
                <div className="flex shrink-0 flex-col gap-1.5">
                  {/* As tall as the field's label, so the button stands by the box, whatever is said under it. */}
                  <span aria-hidden="true" className="invisible text-label">
                    &nbsp;
                  </span>
                  <Button variant="secondary" onClick={() => points.remove(row.key)}>
                    <IconX size={16} aria-hidden="true" />
                    <span className="sr-only">
                      {t('checklistRemovePoint')} {index + 1}
                    </span>
                  </Button>
                </div>
              ) : null}
            </div>
          ))}
          <AddRow
            ref={addPoint}
            label={t('checklistAddAnotherPoint')}
            full={rows.length >= MAX_POINTS}
            onAdd={() => points.add((key) => ({ key, text: '' }))}
          />
        </FormSection>
        <FormEnd
          error={form.error}
          shown={FIELDS}
          words={CHECKLIST_ERRORS}
          cancelHref="/school/checklists"
          saving={save.isPending}
          notReady={false}
        />
      </form>
    </>
  );
}
