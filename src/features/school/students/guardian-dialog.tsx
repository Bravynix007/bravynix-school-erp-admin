'use client';

import { useState } from 'react';
import { FormDialog } from '@/components/shell/form-dialog';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { formProblems, onlyFields } from '@/lib/api/field-errors';
import { ApiError } from '@/lib/api/api-error';
import { reveal } from '@/lib/dom/reveal';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { fullName } from '../display-name';
import { boundFields } from '../person-fields';
import { typedText } from '../person-values';
import { RefreshFailed } from '../refresh-failed';
import { useSchoolToast } from '../toast';
import { useSchoolForm } from '../use-school-form';
import { WriteFailed } from '../write-failed';
import { GUARDIAN_ERRORS } from './errors';
import { GuardianInputs } from './guardian-fields';
import {
  guardianBody,
  guardianChange,
  guardianProblems,
  guardianValues,
  newGuardian,
  type GuardianValues,
} from './student-values';
import type { Guardian } from './types';
import { useAddGuardian, useChangeGuardian } from './use-students';

/** The fields a refusal can name. */
const FIELDS = new Set([
  'firstName',
  'lastName',
  'relation',
  'phone.countryCode',
  'phone.number',
  'alternatePhone',
  'email',
  'occupation',
]);

/** What Reload found: the guardian as they are now, that there is none to change any more, or nothing at all. */
export type Reloaded = 'read' | 'gone' | 'unread';

/** What a change of a guardian who is gone would be answered with. */
const GONE = new ApiError(404, 'NOT_FOUND', 'Not found', '');

/** Adds a guardian to a student (GDN-02), or changes the one `held` (GDN-03). */
export function GuardianDialog({
  studentId,
  held,
  onClose,
  onReload,
}: {
  studentId: string;
  /** The guardian as they were when the change was asked for; none when one is added. */
  held?: Guardian;
  onClose: () => void;
  /** Starts again from the record as it is now, after someone else saved first. */
  onReload: () => Promise<Reloaded>;
}) {
  const t = useWords();
  const toast = useSchoolToast();
  const add = useAddGuardian(studentId);
  const change = useChangeGuardian();
  const save = held ? change : add;
  const attempt = useGuardedWrite();
  const [values, setValues] = useState(() => (held ? guardianValues(held) : newGuardian(0)));
  const [asking, setAsking] = useState(false);
  const [reading, setReading] = useState(false);
  const [reloaded, setReloaded] = useState<Reloaded>();
  // Where the keyboard goes when Reload, which had it, is no longer offered.
  const [refusal, keepFocus] = useFocusIfLost<HTMLDivElement>();
  const { body, ...form } = useSchoolForm<HTMLDivElement>(save.error, GUARDIAN_ERRORS);
  const edit = (patch: Partial<GuardianValues>, ...fields: string[]) => {
    setValues((now) => ({ ...now, ...patch }));
    form.edit(...fields);
  };

  const email = typedText(values.email);
  // Another address, or none, signs the guardian out of the old one, which is told by email.
  const changesLogin = !!held?.email && email?.toLowerCase() !== held.email.toLowerCase();

  const send = () =>
    attempt(
      (settled) =>
        held
          ? change.mutate({ id: held.id, body: guardianChange(values, held.version) }, settled)
          : add.mutate(guardianBody(values), settled),
      () => {
        const name = fullName({ firstName: values.firstName.trim(), lastName: typedText(values.lastName) });
        onClose();
        toast(t(held ? 'studentSaved' : 'guardianAdded', { name }));
      },
    );

  const reload = async () => {
    setReloaded(undefined);
    setReading(true);
    const found = await onReload();
    setReading(false);
    setReloaded(found);
    if (found === 'gone') keepFocus();
  };

  const gone = reloaded === 'gone';
  const error = gone ? GONE : form.error;
  const conflict = error instanceof ApiError && error.code === 'VERSION_CONFLICT';
  return (
    <>
      <FormDialog
        title={held ? t('guardianEditTitle') : t('studentAddGuardian')}
        submitLabel={t('formSave')}
        dismissLabel={t('cancel')}
        // Nothing is sent or closed while the record is read again: what is held is out of date.
        write={{ pending: save.isPending || reading, error: null }}
        submitDisabled={gone}
        onClose={onClose}
        onSubmit={() => {
          if (!form.accept(formProblems(guardianProblems(t, values)))) return;
          if (changesLogin) setAsking(true);
          else send();
        }}
      >
        <div ref={body} className="flex flex-col gap-4">
          <GuardianInputs
            guardian={values}
            field={boundFields<GuardianValues>(values, edit, form.errorOf)}
            primaryFixed={!!held?.isPrimary}
            onPrimary={(isPrimary) => edit({ isPrimary })}
            onEmergency={(isEmergencyContact) => edit({ isEmergencyContact })}
          />
        </div>
        {error && !onlyFields(error, FIELDS) ? (
          <div ref={refusal} tabIndex={-1} className="rounded-md">
            <WriteFailed
              error={error}
              words={GUARDIAN_ERRORS}
              action={
                conflict ? (
                  <Button variant="secondary" size="sm" loading={reading} onClick={() => void reload()}>
                    {t('institutionReload')}
                  </Button>
                ) : undefined
              }
            />
          </div>
        ) : null}
        {reloaded === 'unread' ? (
          <div ref={reveal}>
            <RefreshFailed />
          </div>
        ) : null}
      </FormDialog>
      <ConfirmDialog
        open={asking}
        tone={email ? 'primary' : 'danger'}
        title={email ? t('guardianLoginChangeTitle') : t('guardianLoginRemoveTitle')}
        consequence={email ? t('guardianLoginChangeMessage', { email }) : t('guardianLoginRemoveMessage')}
        confirmLabel={email ? t('guardianLoginChangeConfirm') : t('guardianLoginRemoveConfirm')}
        cancelLabel={t('cancel')}
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false);
          send();
        }}
      />
    </>
  );
}
