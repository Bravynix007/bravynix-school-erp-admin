'use client';

import type { UseQueryResult } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { InlineAlert } from '@/components/ui/inline-alert';
import { KeyValueList } from '@/components/ui/key-value-list';
import { StatusChip } from '@/components/ui/status-chip';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { DeactivateDialog } from '../deactivate-dialog';
import { DetailCard, given, phoneText } from '../details';
import { fullName } from '../display-name';
import { relationName } from '../person-names';
import { useSchoolToast } from '../toast';
import { GUARDIAN_ERRORS } from './errors';
import { GuardianDialog, type Reloaded } from './guardian-dialog';
import { MAX_GUARDIANS } from './student-values';
import type { Guardian, Student } from './types';
import { useRemoveGuardian } from './use-students';

/**
 * A student's parents and guardians. For an active student an Owner or Admin adds one (GDN-02), changes one (GDN-03)
 * and removes one who is not the primary (GDN-04). A dialog stays while the profile is read again, which may show the
 * student deactivated: what it has to say is then still said.
 */
export function StudentGuardians({
  student,
  readAgain,
  onClosed,
}: {
  student: Student;
  /** Reads the student again, for a change that someone else got in ahead of. */
  readAgain: UseQueryResult<Student>['refetch'];
  onClosed: () => void;
}) {
  const t = useWords();
  const toast = useSchoolToast();
  const remove = useRemoveGuardian();
  const attempt = useGuardedWrite();
  // The guardian is held as they were when asked for: the record can be read again while the dialog is open.
  const [open, setOpen] = useState<
    { dialog: 'add' } | { dialog: 'edit' | 'remove'; guardian: Guardian } | null
  >(null);
  const active = student.status === 1;
  const full = student.guardians.length >= MAX_GUARDIANS;
  const close = () => {
    setOpen(null);
    remove.reset();
    // The button that opened it may be gone.
    onClosed();
  };
  /** Starts the change again from what is stored now. */
  const reload = async (id: string): Promise<Reloaded> => {
    const read = await readAgain();
    if (!read.isSuccess) return 'unread';
    // The guardians of a deactivated student are not changed.
    const guardian = read.data.status === 1 ? read.data.guardians.find((one) => one.id === id) : undefined;
    if (!guardian) return 'gone';
    setOpen({ dialog: 'edit', guardian });
    return 'read';
  };
  return (
    <DetailCard title={t('studentFormGuardians')}>
      <ul className="flex flex-col divide-y divide-line-subtle">
        {student.guardians.map((guardian) => {
          const name = fullName(guardian);
          return (
            <GuardianItem key={guardian.id} guardian={guardian}>
              {active ? (
                <>
                  {guardian.email ? null : <InlineAlert tone="info">{t('guardianNoLogin')}</InlineAlert>}
                  {guardian.isPrimary && student.guardians.length > 1 ? (
                    <p className="text-caption text-ink-secondary">{t('guardianKeepPrimary')}</p>
                  ) : null}
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      aria-label={`${t('guardianEdit')} ${name}`}
                      onClick={() => setOpen({ dialog: 'edit', guardian })}
                    >
                      {t('guardianEdit')}
                    </Button>
                    {guardian.isPrimary ? null : (
                      <Button
                        variant="tertiary"
                        size="sm"
                        aria-label={`${t('guardianRemove')} ${name}`}
                        onClick={() => setOpen({ dialog: 'remove', guardian })}
                      >
                        {t('guardianRemove')}
                      </Button>
                    )}
                  </div>
                </>
              ) : null}
            </GuardianItem>
          );
        })}
      </ul>
      {active ? (
        <div className="mt-4 flex flex-col items-start gap-2">
          <Button
            variant="secondary"
            wrap
            aria-disabled={full || undefined}
            onClick={() => setOpen({ dialog: 'add' })}
          >
            {t('studentAddGuardian')}
          </Button>
          {full ? <p className="text-caption text-ink-secondary">{t('errorGuardianLimit')}</p> : null}
        </div>
      ) : null}
      {open?.dialog === 'add' || open?.dialog === 'edit' ? (
        <GuardianDialog
          // Read again after another save, it starts afresh from that.
          key={open.dialog === 'edit' ? open.guardian.version : 'add'}
          studentId={student.id}
          held={open.dialog === 'edit' ? open.guardian : undefined}
          onClose={close}
          // Only a change can be refused for being out of date.
          onReload={() => reload(open.dialog === 'edit' ? open.guardian.id : '')}
        />
      ) : null}
      {open?.dialog === 'remove' ? (
        <DeactivateDialog
          title={t('guardianRemoveTitle', { name: fullName(open.guardian) })}
          consequence={t('guardianRemoveMessage')}
          confirmLabel={t('guardianRemove')}
          pending={remove.isPending}
          error={remove.error}
          words={GUARDIAN_ERRORS}
          onConfirm={() =>
            attempt(
              (settled) => remove.mutate(open.guardian.id, settled),
              () => {
                close();
                toast(t('guardianRemoved', { name: fullName(open.guardian) }));
              },
            )
          }
          onCancel={close}
        />
      ) : null}
    </DetailCard>
  );
}

/** One guardian as the record holds them, with what can be done with them under it. */
function GuardianItem({ guardian, children }: { guardian: Guardian; children: ReactNode }) {
  const t = useWords();
  const relation = relationName(t, guardian.relation);
  return (
    <li className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-body font-semibold wrap-anywhere">{fullName(guardian)}</h3>
        {guardian.isPrimary ? <StatusChip tone="info" label={t('studentGuardianPrimary')} wrap /> : null}
        {guardian.isEmergencyContact ? (
          <StatusChip tone="warning" label={t('studentGuardianEmergency')} wrap />
        ) : null}
        {relation ? <p className="w-full text-caption text-ink-secondary">{relation}</p> : null}
      </div>
      <KeyValueList
        items={given([
          [t('personMobile'), phoneText(guardian.phone)],
          [t('personAlternateNumber'), guardian.alternatePhone],
          [t('studentGuardianEmail'), guardian.email],
          [t('studentGuardianOccupation'), guardian.occupation],
        ])}
      />
      {children}
    </li>
  );
}
