'use client';

import type { UseMutationResult } from '@tanstack/react-query';
import { useState } from 'react';
import { FormDialog } from '@/components/shell/form-dialog';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Dialog } from '@/components/ui/dialog';
import { Mono } from '@/components/ui/mono';
import { TextField } from '@/components/ui/text-field';
import { Textarea } from '@/components/ui/textarea';
import { formProblems } from '@/lib/api/field-errors';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import type { ErrorWords } from './errors';
import { aadhaarDigits } from './person-values';
import { SaveRefused } from './save-refused';
import { useSchoolToast } from './toast';
import { useSchoolForm } from './use-school-form';
import { WriteFailed } from './write-failed';

/** STU-11 and STF-12: a reason is kept with the reveal, of these lengths. */
const REASON = { shortest: 10, longest: 500 };

/** What one kind of number is called, and what is said of it. */
export interface NumberWords {
  label: string;
  set: string;
  change: string;
  clear: string;
  clearTitle: string;
  clearMessage: string;
  saved: string;
  /** Said instead of `saved` when the server notes that another Institution holds the number too. */
  savedElsewhere?: string;
  cleared: string;
  /** What the field says when what was typed is not a number. */
  invalid: string;
  helper?: string;
}

/** How one kind of number is typed. */
export interface NumberKind {
  /** The API's name of the field, so that a refusal of it is said under it. */
  field: string;
  /** The number to send for what was typed; `null` when it is not one. */
  parse: (typed: string) => string | null;
  maxLength: number;
  inputMode?: 'numeric';
  /** Whether the field starts with the number held: one shown whole can, a masked one cannot. */
  prefill?: boolean;
}

/** An Aadhaar number, under the name the API gives the field: twelve digits, typed in fours. */
export const aadhaarKind = (field: string): NumberKind => ({
  field,
  parse: aadhaarDigits,
  maxLength: 14,
  inputMode: 'numeric',
});

export type NumberChange = UseMutationResult<{ elsewhere: boolean }, unknown, string | null>;
export type NumberReveal = UseMutationResult<string, unknown, string>;

/**
 * One identity number of a profile: as held, with a way to set it and clear it and, for one that is masked, to show it
 * whole for a reason.
 */
export function IdentityNumber({
  value,
  words,
  kind,
  errors,
  change,
  reveal,
  changeable,
}: {
  value: string | null;
  words: NumberWords;
  kind: NumberKind;
  errors: ErrorWords;
  change: NumberChange;
  reveal?: NumberReveal;
  /** False for a deactivated record: a number can still be shown, but no longer set or cleared. */
  changeable: boolean;
}) {
  const t = useWords();
  const [open, setOpen] = useState<'set' | 'clear' | 'reveal' | null>(null);
  const toast = useSchoolToast();
  const attempt = useGuardedWrite();
  const [whole, keepFocus] = useFocusIfLost<HTMLDivElement>();
  const close = () => {
    // The button that opened the dialog can be gone: with the number cleared, or the record deactivated meanwhile.
    keepFocus();
    setOpen(null);
    change.reset();
    // Nothing of a number that was shown is held once its dialog is gone.
    reveal?.reset();
  };
  return (
    <div ref={whole} tabIndex={-1} className="flex flex-col items-start gap-2 rounded-md">
      <dl>
        <dt className="text-label text-ink-secondary">{words.label}</dt>
        <dd className="text-body wrap-anywhere text-ink">
          {value ? <Mono className="wrap-anywhere">{value}</Mono> : t('studentProfileNotSet')}
        </dd>
      </dl>
      <div role="group" aria-label={words.label} className="flex flex-wrap gap-2">
        {reveal && value ? (
          <Button variant="secondary" size="sm" onClick={() => setOpen('reveal')}>
            {t('aadhaarShow')}
          </Button>
        ) : null}
        {changeable ? (
          <Button variant="secondary" size="sm" onClick={() => setOpen('set')}>
            {value ? words.change : words.set}
          </Button>
        ) : null}
        {changeable && value ? (
          <Button variant="tertiary" size="sm" onClick={() => setOpen('clear')}>
            {words.clear}
          </Button>
        ) : null}
      </div>
      {open === 'set' ? (
        <SetNumber
          words={words}
          kind={kind}
          errors={errors}
          change={change}
          held={kind.prefill ? value : null}
          onClose={close}
        />
      ) : null}
      <ConfirmDialog
        open={open === 'clear'}
        tone="danger"
        title={words.clearTitle}
        consequence={words.clearMessage}
        confirmLabel={words.clear}
        cancelLabel={t('cancel')}
        loading={change.isPending}
        onCancel={close}
        onConfirm={() =>
          attempt(
            (settled) => change.mutate(null, settled),
            () => {
              close();
              toast(words.cleared);
            },
          )
        }
      >
        {open === 'clear' && change.error ? <WriteFailed error={change.error} words={errors} /> : null}
      </ConfirmDialog>
      {open === 'reveal' && reveal ? (
        <RevealNumber label={words.label} errors={errors} reveal={reveal} onClose={close} />
      ) : null}
    </div>
  );
}

function SetNumber({
  words,
  kind,
  errors,
  change,
  held,
  onClose,
}: {
  words: NumberWords;
  kind: NumberKind;
  errors: ErrorWords;
  change: NumberChange;
  held: string | null;
  onClose: () => void;
}) {
  const t = useWords();
  const toast = useSchoolToast();
  const attempt = useGuardedWrite();
  const [typed, setTyped] = useState(held ?? '');
  const { body, ...form } = useSchoolForm<HTMLDivElement>(change.error, errors);
  return (
    <FormDialog
      title={words.label}
      submitLabel={t('aadhaarSave')}
      dismissLabel={t('cancel')}
      write={{ pending: change.isPending, error: null }}
      onClose={onClose}
      onSubmit={() => {
        const number = kind.parse(typed);
        if (!form.accept(formProblems({ [kind.field]: number === null && words.invalid }))) return;
        attempt<{ elsewhere: boolean }>(
          (settled) => change.mutate(number!, settled),
          ({ elsewhere }) => {
            onClose();
            toast((elsewhere && words.savedElsewhere) || words.saved);
          },
        );
      }}
    >
      <div ref={body}>
        <TextField
          label={words.label}
          hint={words.helper}
          inputMode={kind.inputMode}
          maxLength={kind.maxLength}
          autoComplete="off"
          value={typed}
          error={form.errorOf(kind.field)}
          onChange={(event) => {
            setTyped(event.target.value);
            form.edit(kind.field);
          }}
        />
      </div>
      <SaveRefused error={form.error} fields={new Set([kind.field])} words={errors} onBackToList={onClose} />
    </FormDialog>
  );
}

/** Asks why, then shows the number for as long as the dialog is open. */
function RevealNumber({
  label,
  errors,
  reveal,
  onClose,
}: {
  label: string;
  errors: ErrorWords;
  reveal: NumberReveal;
  onClose: () => void;
}) {
  const t = useWords();
  const attempt = useGuardedWrite();
  const [reason, setReason] = useState('');
  const { body, ...form } = useSchoolForm<HTMLDivElement>(reveal.error, errors);
  if (reveal.data !== undefined) {
    return (
      <Dialog
        open
        onClose={onClose}
        title={label}
        footer={<Button onClick={onClose}>{t('aadhaarDone')}</Button>}
      >
        {/* In fours, as the card prints it. */}
        <p className="text-h2 font-semibold wrap-anywhere">
          <Mono>{reveal.data.replace(/(\d{4})(?=\d)/g, '$1 ')}</Mono>
        </p>
        <p className="mt-2 text-caption text-ink-secondary">{t('aadhaarRevealed')}</p>
      </Dialog>
    );
  }
  return (
    <FormDialog
      title={t('aadhaarRevealTitle')}
      submitLabel={t('aadhaarRevealAction')}
      dismissLabel={t('cancel')}
      write={{ pending: reveal.isPending, error: null }}
      onClose={onClose}
      onSubmit={() => {
        const short = reason.trim().length < REASON.shortest;
        if (!form.accept(formProblems({ reason: short && t('aadhaarReasonShort') }))) return;
        attempt((settled) => reveal.mutate(reason.trim(), settled));
      }}
    >
      <div ref={body}>
        <Textarea
          label={t('aadhaarReason')}
          hint={t('aadhaarReasonHelper')}
          rows={3}
          maxLength={REASON.longest}
          value={reason}
          error={form.errorOf('reason')}
          onChange={(event) => {
            setReason(event.target.value);
            form.edit('reason');
          }}
        />
      </div>
      <SaveRefused error={form.error} fields={new Set(['reason'])} words={errors} onBackToList={onClose} />
    </FormDialog>
  );
}
