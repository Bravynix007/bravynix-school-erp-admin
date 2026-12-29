'use client';

import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { StatusChip } from '@/components/ui/status-chip';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords } from '@/words/words';
import { fullName } from '../display-name';
import type { ErrorWords } from '../errors';
import { useInstitutions } from '../institutions/use-institutions';
import { useSchoolToast } from '../toast';
import { WriteFailed } from '../write-failed';
import { STAFF_ACCESS_ERRORS } from './errors';
import { ReadCard } from './read-card';
import type { StaffMember } from './types';
import { useAdminAccess, useSetAdminAccess } from './use-staff';

/** The codes INS-09 and INS-10 add (API design 10.5). */
const GRANT_ERRORS: ErrorWords = {
  ...STAFF_ACCESS_ERRORS,
  ALREADY_ADMIN: 'errorAdminAlready',
  STAFF_NOT_AT_INSTITUTION: 'errorAdminNotAtInstitution',
  INVALID_STATE: 'errorAdminAccountState',
};
/** Taken away by someone else meanwhile. */
const REVOKE_ERRORS: ErrorWords = { ...GRANT_ERRORS, NOT_FOUND: 'errorAdminNotHeld' };

interface Change {
  institution: { id: string; name: string };
  grant: boolean;
}

/**
 * Whether they are an Institution Admin at each Institution they are at, with the button that makes them one or takes
 * it away after asking (INS-08 to INS-10), which the Society Owner alone can do.
 */
export function StaffAdminAccess({ member }: { member: StaffMember }) {
  const t = useWords();
  const id = useId();
  const institutions = useInstitutions();
  // Their home Institution and the other ones, of those still open.
  const at = institutions.data?.filter(
    (one) => one.id === member.homeInstitutionId || member.institutionIds.includes(one.id),
  );
  const held = useAdminAccess(
    member.id,
    at?.map((one) => one.id),
  );
  const change = useSetAdminAccess(member.id);
  const attempt = useGuardedWrite();
  const toast = useSchoolToast();
  // What was asked, held so that the question keeps its words while the record behind it changes.
  const [asked, setAsked] = useState<Change | null>(null);
  const [open, setOpen] = useState(false);
  // What was asked can take the row away, such as an Institution the member is no longer at, and the keyboard with it.
  const [card, rescue] = useFocusIfLost<HTMLDivElement>();
  const name = fullName(member);
  // The Institution a change is on its way to, or was refused at.
  const last = change.variables?.institutionId;
  const listed = at?.some((one) => one.id === last);
  const refusal = change.error ? (
    <WriteFailed error={change.error} words={change.variables?.grant ? GRANT_ERRORS : REVOKE_ERRORS} />
  ) : null;

  const read = {
    ready: at !== undefined && held.data !== undefined,
    error: institutions.isError ? institutions.error : held.isError ? held.error : null,
    stale: institutions.isError || held.isError,
    retry: () => {
      if (institutions.isError) void institutions.refetch();
      if (held.isError) void held.refetch();
    },
  };

  const confirm = () => {
    const { institution, grant } = asked!;
    const close = () => {
      setOpen(false);
      rescue();
    };
    attempt(
      // Refused or done, the question is over: a refusal is said on the card, over how things now are.
      (settled) =>
        change.mutate(
          { institutionId: institution.id, grant },
          {
            onSuccess: settled.onSuccess,
            onError: () => {
              close();
              settled.onError();
            },
          },
        ),
      () => {
        close();
        toast(t(grant ? 'staffAdminGranted' : 'staffAdminRevoked', { name, institution: institution.name }));
      },
    );
  };

  return (
    <div ref={card} tabIndex={-1} className="rounded-md">
      <ReadCard title={t('staffAdminTitle')} helper={t('staffAdminHelper')} read={read}>
        {at?.length === 0 ? (
          <p className="text-body">{t('staffAdminEmpty')}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {at?.map((institution) => {
              const admin = held.data?.includes(institution.id) === true;
              const nameId = `${id}-${institution.id}`;
              return (
                <li
                  key={institution.id}
                  aria-labelledby={nameId}
                  className="flex flex-col items-start gap-2 py-3 first:pt-0 last:pb-0"
                >
                  <p id={nameId} className="text-label font-medium wrap-anywhere">
                    {institution.name}
                  </p>
                  {admin ? (
                    <StatusChip tone="info" label={t('staffAdminIs')} />
                  ) : (
                    <p className="text-caption text-ink-secondary">{t('staffAdminIsNot')}</p>
                  )}
                  {last === institution.id ? refusal : null}
                  <Button
                    variant="secondary"
                    wrap
                    aria-describedby={nameId}
                    // One change at a time: a second would be asked on top of an answer not yet read.
                    aria-disabled={change.isPending && last !== institution.id}
                    loading={change.isPending && last === institution.id}
                    onClick={() => {
                      change.reset();
                      setAsked({ institution, grant: !admin });
                      setOpen(true);
                    }}
                  >
                    {t(admin ? 'staffAdminRevokeAction' : 'staffAdminGrantAction')}
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
        {/* An Institution they are no longer at has no row, so what was refused there is said here. */}
        {listed ? null : refusal}
        {asked ? (
          <ConfirmDialog
            open={open}
            tone={asked.grant ? 'primary' : 'danger'}
            title={t(asked.grant ? 'staffAdminGrantTitle' : 'staffAdminRevokeTitle', {
              name,
              institution: asked.institution.name,
            })}
            consequence={t(asked.grant ? 'staffAdminGrantMessage' : 'staffAdminRevokeMessage')}
            confirmLabel={t(asked.grant ? 'staffAdminGrantAction' : 'staffAdminRevokeAction')}
            cancelLabel={t('cancel')}
            loading={change.isPending}
            onCancel={() => setOpen(false)}
            onConfirm={confirm}
          />
        ) : null}
      </ReadCard>
    </div>
  );
}
