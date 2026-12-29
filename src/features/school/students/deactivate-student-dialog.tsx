'use client';

import { useId, useState } from 'react';
import { FormDialog } from '@/components/shell/form-dialog';
import { Radio } from '@/components/ui/radio';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { fullName } from '../display-name';
import { useSchoolToast } from '../toast';
import { WriteFailed } from '../write-failed';
import type { LeavingReason, Student } from './types';
import { useDeactivateStudent } from './use-students';

const REASONS = [
  [1, 'studentsReasonLeft'],
  [2, 'studentsReasonMistake'],
  [3, 'studentsReasonOther'],
] as const;

/** Asks why a student is deactivated, and does it (STU-05). */
export function DeactivateStudentDialog({
  student,
  onClose,
  onDone,
}: {
  student: Student;
  onClose: () => void;
  onDone: () => void;
}) {
  const t = useWords();
  const toast = useSchoolToast();
  const deactivate = useDeactivateStudent(student.id);
  const attempt = useGuardedWrite();
  const [reason, setReason] = useState<LeavingReason | null>(null);
  const name = useId();
  return (
    <FormDialog
      title={t('studentsDeactivateTitle', { name: fullName(student) })}
      submitLabel={t('studentsDeactivate')}
      submitDisabled={reason === null}
      dismissLabel={t('cancel')}
      tone="danger"
      write={{ pending: deactivate.isPending, error: null }}
      onClose={onClose}
      onSubmit={() =>
        attempt(
          (settled) => deactivate.mutate(reason!, settled),
          () => {
            onDone();
            toast(t('studentsDeactivated', { name: fullName(student) }));
          },
        )
      }
    >
      <fieldset className="min-w-0">
        <legend className="mb-2 text-body">{t('studentsDeactivateMessage')}</legend>
        {REASONS.map(([value, word]) => (
          <Radio
            key={value}
            name={name}
            label={t(word)}
            checked={reason === value}
            onChange={() => setReason(value)}
          />
        ))}
      </fieldset>
      {deactivate.error ? (
        <WriteFailed error={deactivate.error} words={{ NOT_FOUND: 'errorStudentNotFound' }} />
      ) : null}
    </FormDialog>
  );
}
