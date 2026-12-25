'use client';

import Link from 'next/link';
import { AuditDiff } from '@/components/ui/audit-diff';
import { Button } from '@/components/ui/button';
import { KeyValueList } from '@/components/ui/key-value-list';
import { Mono } from '@/components/ui/mono';
import { SideSheet } from '@/components/ui/side-sheet';
import { StatusChip } from '@/components/ui/status-chip';
import { institutionWorkspaceHref } from '@/features/institutions/institution-workspace';
import { useInstitution } from '@/features/institutions/use-institutions';
import { societyWorkspaceHref } from '@/features/societies/societies-list';
import { DeletionStatus, type SocietySummary } from '@/features/societies/types';
import { formatInstantSeconds } from '@/lib/format/date';
import { actionText, fieldChanges, OUTCOMES, roleName } from './audit-text';
import type { AuditEntry } from './types';

/** What the sheet can narrow the log to: the person, the Society or the Institution of the entry. */
export interface AuditNarrow {
  person: (entry: AuditEntry) => void;
  society: (entry: AuditEntry) => void;
  institution: (entry: AuditEntry) => void;
}

/**
 * One entry in full (STITCH_PROMPT 4.2): who, what, where, the outcome, and the values before and after, field by
 * field. The caller's address and browser never leave the API. `society` is what the list already knows of it.
 */
export function AuditSheet({
  entry,
  society,
  narrow,
  onClose,
}: {
  entry: AuditEntry;
  society: SocietySummary | null;
  narrow: AuditNarrow;
  onClose: () => void;
}) {
  // A deleted Society's schools have no page left to read or to open.
  const gone = society?.deletionStatus === DeletionStatus.Deleted;
  const institution = useInstitution(gone ? null : entry.institutionId);
  const outcome = OUTCOMES[entry.outcome];
  const changes = fieldChanges(entry.oldValues, entry.newValues);
  const role = roleName(entry.actor.roleCode);

  return (
    <SideSheet
      open
      onClose={onClose}
      title={actionText(entry.action)}
      status={<StatusChip tone={outcome.tone} label={outcome.label} />}
      footer={
        <div className="flex flex-wrap gap-2">
          {entry.actor.userId ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                narrow.person(entry);
                onClose();
              }}
            >
              Only this person
            </Button>
          ) : null}
          {entry.societyId ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                narrow.society(entry);
                onClose();
              }}
            >
              Only this Society
            </Button>
          ) : null}
          {entry.institutionId ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                narrow.institution(entry);
                onClose();
              }}
            >
              Only this Institution
            </Button>
          ) : null}
        </div>
      }
    >
      <div className="flex flex-col gap-6">
        <KeyValueList
          items={[
            {
              label: 'When',
              value: <span className="tabular">{formatInstantSeconds(entry.createdAt)}</span>,
            },
            {
              label: 'Who',
              value: (
                <>
                  {entry.actor.displayName ?? 'System'}
                  {role ? <span className="block text-caption text-ink-secondary">{role}</span> : null}
                  {entry.actor.viaSupportAccess ? (
                    <span className="mt-1 inline-block rounded-sm border border-warning px-1.5 text-caption text-warning">
                      Support session
                    </span>
                  ) : null}
                </>
              ),
            },
            { label: 'Action', value: <Mono>{entry.action}</Mono> },
            {
              label: 'Society',
              value: entry.societyId ? (
                <Link href={societyWorkspaceHref(entry.societyId)} className="text-primary hover:underline">
                  {society?.name ?? 'Open the Society'}
                </Link>
              ) : (
                'The platform'
              ),
            },
            ...(entry.institutionId
              ? [
                  {
                    label: 'Institution',
                    value: gone ? (
                      'Deleted with its Society'
                    ) : (
                      <Link
                        href={institutionWorkspaceHref(entry.institutionId)}
                        className="text-primary hover:underline"
                      >
                        {institution.data?.name ?? 'Open the Institution'}
                      </Link>
                    ),
                  },
                ]
              : []),
            ...(entry.entityType
              ? [
                  {
                    label: 'Record',
                    value: (
                      <>
                        {entry.entityType}
                        {entry.entityId ? (
                          <Mono className="block text-caption text-ink-secondary">{entry.entityId}</Mono>
                        ) : null}
                      </>
                    ),
                  },
                ]
              : []),
            ...(entry.reason ? [{ label: 'Reason', value: entry.reason }] : []),
            ...(entry.requestId ? [{ label: 'Request ID', value: <Mono>{entry.requestId}</Mono> }] : []),
          ]}
        />
        <section aria-labelledby="audit-changes">
          <h3 id="audit-changes" className="mb-2 text-h3 font-semibold">
            What changed
          </h3>
          {changes.length > 0 ? (
            <AuditDiff changes={changes} caption="Values before and after" />
          ) : (
            <p className="text-caption text-ink-secondary">This entry recorded no values.</p>
          )}
        </section>
      </div>
    </SideSheet>
  );
}
