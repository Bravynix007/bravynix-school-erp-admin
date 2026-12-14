'use client';

import Link from 'next/link';
import { useState } from 'react';
import { LoadFailed } from '@/components/shell/load-failed';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { InlineAlert } from '@/components/ui/inline-alert';
import { KeyValueList } from '@/components/ui/key-value-list';
import { SideSheet } from '@/components/ui/side-sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { StatusChip } from '@/components/ui/status-chip';
import { WriteError } from '@/components/shell/write-error';
import { institutionWorkspaceHref } from '@/features/institutions/institution-workspace';
import { societyWorkspaceHref } from '@/features/societies/societies-list';
import { formatInstant } from '@/lib/format/date';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { reasonName, REPORT_ERROR_COPY, statusName, statusToneOf } from './ai-report-text';
import { ResolveDialog } from './resolve-dialog';
import type { AiReportDetail, ChatLine } from './types';
import { useAiReport, useChangeAiReportStatus } from './use-ai-reports';

/**
 * PLT-35 and PLT-36: one report in full, with the Society and Institution named and the day's chat up to the answer.
 * New can go to In review or Resolved, In review to Resolved; Resolved is final and its chat is gone (PRD 7.15).
 */
export function AiReportSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const query = useAiReport(id);
  const report = query.data;
  return (
    <SideSheet
      open
      onClose={onClose}
      title={report ? `Report from ${report.institution.name}` : 'AI report'}
      status={
        report ? (
          <StatusChip tone={statusToneOf(report.reportStatus)} label={statusName(report.reportStatus)} />
        ) : null
      }
      footer={
        report ? (
          <Actions
            key={`${report.id}:${report.version}`}
            report={report}
            onReload={() => void query.refetch()}
          />
        ) : undefined
      }
    >
      {query.isPending ? (
        <div role="status" aria-label="Loading the report" className="flex flex-col gap-4">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : query.isError ? (
        <LoadFailed
          error={query.error}
          onRetry={() => void query.refetch()}
          list={{ href: '/ai-reports', label: 'AI reports' }}
        />
      ) : (
        <ReportBody report={query.data} />
      )}
    </SideSheet>
  );
}

function person(ref: { displayName: string } | null): string {
  return ref ? ref.displayName || 'Unnamed' : 'Unknown';
}

function ReportBody({ report }: { report: AiReportDetail }) {
  const resolved = report.reportStatus === 3;
  return (
    <div className="flex flex-col gap-6">
      <KeyValueList
        items={[
          { label: 'Reported', value: <span className="tabular">{formatInstant(report.createdAt)}</span> },
          { label: 'Reported by', value: person(report.reporter) },
          {
            label: 'Society',
            value: (
              <Link href={societyWorkspaceHref(report.society.id)} className="text-primary hover:underline">
                {report.society.name}
              </Link>
            ),
          },
          {
            label: 'Institution',
            value: (
              <Link
                href={institutionWorkspaceHref(report.institution.id)}
                className="text-primary hover:underline"
              >
                {report.institution.name}
              </Link>
            ),
          },
          { label: 'Reason', value: reasonName(report.reason) },
          ...(report.comment ? [{ label: 'Comment', value: <Quote text={report.comment} /> }] : []),
        ]}
      />
      {resolved ? (
        <section aria-label="Resolution" className="flex flex-col gap-3">
          <h3 className="text-h3 font-semibold">Resolution</h3>
          <Quote text={report.resolutionNote ?? ''} />
          <p className="text-caption text-ink-secondary">
            {person(report.statusChangedBy)}
            {report.statusChangedAt ? ` · ${formatInstant(report.statusChangedAt)}` : ''}
          </p>
          <InlineAlert tone="info">
            The reported answer and the chat copy were deleted when the report was resolved
            {report.chatPurgedAt ? ` on ${formatInstant(report.chatPurgedAt)}` : ''}.
          </InlineAlert>
        </section>
      ) : (
        <>
          {report.reportStatus === 2 ? (
            <p className="text-caption text-ink-secondary">
              In review since {report.statusChangedAt ? formatInstant(report.statusChangedAt) : 'earlier'} by{' '}
              {person(report.statusChangedBy)}.
            </p>
          ) : null}
          <ChatCopy lines={report.chatCopy} marksReported={report.reportedAnswer !== null} />
        </>
      )}
    </div>
  );
}

/** Text a person or the AI wrote: shown as text only, with its line breaks, never as markup. */
function Quote({ text }: { text: string }) {
  return <p className="whitespace-pre-wrap">{text}</p>;
}

/** The day's chat up to the reported answer, which is the last line (API design 10.28). */
function ChatCopy({ lines, marksReported }: { lines: ChatLine[] | null; marksReported: boolean }) {
  if (lines === null || lines.length === 0) {
    return <InlineAlert tone="info">There is no chat copy for this report.</InlineAlert>;
  }
  const last = lines.length - 1;
  return (
    <section aria-label="Chat copy" className="flex flex-col gap-3">
      <h3 className="text-h3 font-semibold">Chat copy</h3>
      <p className="text-caption text-ink-secondary">
        The day’s chat up to the reported answer. Only Super Admins see it, and it is deleted when you resolve
        the report.
      </p>
      <ol className="flex flex-col gap-3">
        {lines.map((line, index) => {
          const reported = index === last && marksReported;
          return (
            <li
              key={line.id}
              className={
                line.sender === 'user'
                  ? 'rounded-md border border-line-subtle bg-sunken p-3'
                  : reported
                    ? 'rounded-md border border-warning bg-warning-bg p-3'
                    : 'rounded-md border border-line bg-surface p-3'
              }
            >
              <p className="text-caption text-ink-secondary">
                {line.sender === 'user' ? 'Student or parent' : 'AI'} ·{' '}
                <span className="tabular">{formatInstant(line.createdAt)}</span>
                {reported ? ' · Reported answer' : ''}
              </p>
              <Quote text={line.content} />
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** The status buttons the report's state allows, and the writes behind them. */
function Actions({ report, onReload }: { report: AiReportDetail; onReload: () => void }) {
  const attempt = useGuardedWrite();
  const change = useChangeAiReportStatus(report.id);
  const [dialog, setDialog] = useState<'review' | 'resolve' | null>(null);
  if (report.reportStatus === 3) return null;

  const close = () => {
    change.reset();
    setDialog(null);
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      {report.reportStatus === 1 ? (
        <Button variant="secondary" onClick={() => setDialog('review')}>
          Start review
        </Button>
      ) : null}
      <Button onClick={() => setDialog('resolve')}>Resolve</Button>
      {change.isError && dialog === null ? (
        <div className="basis-full">
          <WriteError error={change.error} onReload={onReload} overrides={REPORT_ERROR_COPY} />
        </div>
      ) : null}
      {report.reportStatus === 1 ? (
        <ConfirmDialog
          open={dialog === 'review'}
          title="Start the review?"
          consequence="The report moves to In review, so the other Super Admins can see it is being looked at."
          confirmLabel="Start review"
          loading={change.isPending}
          onCancel={close}
          onConfirm={() =>
            attempt<AiReportDetail>(
              (settled) => change.mutate({ version: report.version, reportStatus: 2 }, settled),
              () => setDialog(null),
            )
          }
        >
          {change.isError ? (
            <WriteError error={change.error} onReload={onReload} overrides={REPORT_ERROR_COPY} />
          ) : null}
        </ConfirmDialog>
      ) : null}
      {dialog === 'resolve' ? (
        <ResolveDialog
          write={{
            pending: change.isPending,
            error: change.error,
            onReload: onReload,
            overrides: REPORT_ERROR_COPY,
          }}
          onEdit={() => {
            if (change.isError) change.reset();
          }}
          onClose={close}
          onSubmit={(note) =>
            attempt<AiReportDetail>(
              (settled) =>
                change.mutate({ version: report.version, reportStatus: 3, resolutionNote: note }, settled),
              () => setDialog(null),
            )
          }
        />
      ) : null}
    </div>
  );
}
