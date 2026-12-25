'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { LoadFailed } from '@/components/shell/load-failed';
import { WriteError } from '@/components/shell/write-error';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { InlineAlert } from '@/components/ui/inline-alert';
import { Mono } from '@/components/ui/mono';
import { OtpInput } from '@/components/ui/otp-input';
import { SideSheet } from '@/components/ui/side-sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { TextField } from '@/components/ui/text-field';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';
import { StartExport } from '@/features/exports/start-export';
import { useRecentExportsOf } from '@/features/exports/use-exports';
import { ApiError } from '@/lib/api/api-error';
import { RunStatus, inProgress } from '@/lib/api/operations';
import { reveal } from '@/lib/dom/reveal';
import { formatCount, formatFileSize } from '@/lib/format/count';
import { addDays, formatInstant, formatSchoolDate, todayIst } from '@/lib/format/date';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import {
  DELETION_WAIT_DAYS,
  NOT_SKIPPED,
  SKIP_REASON_MAX,
  deletionFormErrors,
  emptyDeletionForm,
  reasonField,
  scheduleBody,
  type DeletionForm,
  type Skip,
} from './deletion-form';
import type { DeletionPreview, DeletionSchool, SocietyDetail } from './types';
import { useDeletionPreview, useScheduleDeletion } from './use-societies';

/** What the API refuses that is shown beside a field, not in the banner. */
const FIELD_REFUSALS: Record<string, { field: string; message: string }> = {
  CONFIRMATION_MISMATCH: { field: 'confirmName', message: 'That is not the name of this Society.' },
  MFA_INVALID: {
    field: 'totpCode',
    message: 'That code is not right or was already used. Enter the new one from your authenticator app.',
  },
};

const SCHEDULE_OVERRIDES: Record<string, string> = {
  EXPORT_MISSING: 'Some schools have no export. Export them, or say why they need none.',
  INVALID_STATE:
    'This Society can’t be scheduled now: it was reactivated, or a deletion is already set. Reload to see it.',
  AUTH_LOCKED: 'Your authenticator is locked after too many wrong codes. Try again later.',
  MFA_NOT_ENROLLED: 'Your authenticator is not set up. Sign out and in again to set it up.',
};

/** The schools an `EXPORT_MISSING` refusal names (API design 10.4m). */
function missingSchools(error: unknown): Set<string> {
  if (!(error instanceof ApiError) || error.code !== 'EXPORT_MISSING') return new Set();
  const named = (error.details.institutions ?? []) as { id: string }[];
  return new Set(named.map((institution) => institution.id));
}

const plural = (count: number, one: string, many = `${one}s`) =>
  `${formatCount(count)} ${count === 1 ? one : many}`;

/**
 * PLT-61 and PLT-62: what the deletion would remove, each school's export, the Society's name and a fresh
 * authenticator code, in a 640 px sheet (DESIGN.md 19). Mounted only while open.
 */
export function ScheduleDeletionSheet({
  society,
  onClose,
  onReload,
}: {
  society: SocietyDetail;
  onClose: () => void;
  /** The Society is not as this screen showed it: read it again. */
  onReload: () => void;
}) {
  const preview = useDeletionPreview(society.id);
  const schedule = useScheduleDeletion(society.id);
  const toast = useToast();
  const attempt = useGuardedWrite();
  const formId = useId();
  const [form, setForm] = useState<DeletionForm>(emptyDeletionForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [exporting, setExporting] = useState<DeletionSchool | null>(null);
  const exports = useSchoolExports(preview.data?.institutions ?? []);
  const refusal = schedule.error instanceof ApiError ? FIELD_REFUSALS[schedule.error.code] : undefined;
  const missing = missingSchools(schedule.error);
  const dueDay = formatSchoolDate(addDays(todayIst(), DELETION_WAIT_DAYS));
  const formRef = useRef<HTMLFormElement>(null);

  // The first wrong field takes the focus and comes into view, with the message under it.
  useEffect(() => {
    const wrong = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    wrong?.focus({ preventScroll: true });
    wrong?.scrollIntoView({ block: 'center' });
  }, [errors, refusal]);

  function change(next: Partial<DeletionForm>) {
    setForm((current) => ({ ...current, ...next }));
    setErrors({});
    if (schedule.isError) schedule.reset();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (schedule.isPending) return;
    // A school whose export finished after it was ticked needs no reason any more.
    const sent = {
      ...form,
      skips: Object.fromEntries(Object.entries(form.skips).filter(([id]) => !exports.get(id)?.exportedAt)),
    };
    const found = deletionFormErrors(sent);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    attempt(
      (settled) =>
        schedule.mutate(scheduleBody(sent, society.version), {
          ...settled,
          onError: (error) => {
            // A code works once, so the box is emptied for the next one.
            if (error instanceof ApiError && error.code === 'MFA_INVALID') {
              setForm((current) => ({ ...current, totpCode: '' }));
            }
            settled.onError();
          },
        }),
      () => {
        toast.success(`Deletion scheduled for ${dueDay}`);
        onClose();
      },
    );
  }

  const errorOf = (field: string) =>
    errors[field] ?? (refusal?.field === field ? refusal.message : undefined);

  return (
    <>
      <SideSheet
        open
        wide
        onClose={() => {
          if (!schedule.isPending) onClose();
        }}
        title={`Delete the data of ${society.name}`}
        footer={
          <>
            <Button variant="secondary" onClick={onClose} disabled={schedule.isPending}>
              Cancel
            </Button>
            <Button
              type="submit"
              form={formId}
              variant="danger"
              loading={schedule.isPending}
              disabled={!preview.data}
            >
              Schedule deletion on {dueDay}
            </Button>
          </>
        }
      >
        {preview.data ? (
          <form id={formId} ref={formRef} noValidate onSubmit={submit} className="flex flex-col gap-6">
            {/* Above the fields, and brought into view: the sheet is long, and the button is outside it. */}
            {schedule.error && !refusal ? (
              <div ref={reveal}>
                <WriteError
                  error={schedule.error}
                  overrides={SCHEDULE_OVERRIDES}
                  onReload={() => {
                    onReload();
                    onClose();
                  }}
                />
              </div>
            ) : null}
            <p className="text-body text-ink-secondary">
              On {dueDay} at 02:30 IST every record, photo and document of this Society and its schools is
              deleted, and cannot be recovered. Until then you can cancel it. The Owners are emailed.
            </p>
            <Schools
              preview={preview.data}
              exports={exports}
              form={form}
              errorOf={errorOf}
              missing={missing}
              onSkip={(institutionId, skip) => change({ skips: { ...form.skips, [institutionId]: skip } })}
              onStartExport={setExporting}
            />
            <People preview={preview.data} />
            <TextField
              label="Type the Society’s name to confirm"
              requiredMark
              autoComplete="off"
              hint={society.name}
              value={form.confirmName}
              onChange={(event) => change({ confirmName: event.target.value })}
              error={errorOf('confirmName')}
            />
            <OtpInput
              label="Authenticator code"
              value={form.totpCode}
              onChange={(totpCode) => change({ totpCode })}
              error={errorOf('totpCode')}
              disabled={schedule.isPending}
            />
          </form>
        ) : preview.isError ? (
          <LoadFailed
            error={preview.error}
            onRetry={() => void preview.refetch()}
            list={{ href: '/societies', label: 'Societies' }}
          />
        ) : (
          <div role="status" aria-label="Counting what would be deleted" className="flex flex-col gap-4">
            <Skeleton className="h-5 w-64" />
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
          </div>
        )}
      </SideSheet>
      {/* Outside the sheet's form: a dialog with a form of its own. */}
      {exporting ? (
        <StartExport
          institutionId={exporting.id}
          institutionName={exporting.name}
          onClose={() => setExporting(null)}
          onStarted={() => {
            setExporting(null);
            toast.success(`Export of ${exporting.name} started`);
          }}
        />
      ) : null}
    </>
  );
}

/** Where a school's export stands. */
interface SchoolExport {
  /** When its newest finished export was made; the preview's answer until the live list says otherwise. */
  exportedAt: string | undefined;
  running: boolean;
}

function useSchoolExports(schools: DeletionSchool[]): Map<string, SchoolExport> {
  const recent = useRecentExportsOf(schools.map((school) => school.id));
  return new Map(
    schools.map((school, index) => {
      const runs = recent[index]?.data?.items ?? [];
      const finished = runs.find((run) => run.runStatus === RunStatus.Completed)?.finishedAt;
      return [
        school.id,
        {
          exportedAt: finished ?? school.latestExport?.finishedAt,
          running: runs.some((run) => inProgress(run.runStatus)),
        },
      ];
    }),
  );
}

function Schools({
  preview,
  exports,
  form,
  errorOf,
  missing,
  onSkip,
  onStartExport,
}: {
  preview: DeletionPreview;
  exports: Map<string, SchoolExport>;
  form: DeletionForm;
  errorOf: (field: string) => string | undefined;
  missing: Set<string>;
  onSkip: (institutionId: string, skip: Skip) => void;
  onStartExport: (school: DeletionSchool) => void;
}) {
  return (
    <section aria-label="Schools" className="flex flex-col gap-3">
      <h3 className="text-h3 font-semibold">Schools and their exports</h3>
      {preview.institutions.length === 0 ? (
        <p className="text-body text-ink-secondary">This Society has no schools.</p>
      ) : (
        <ul className="divide-y divide-line-subtle rounded-lg border border-line">
          {preview.institutions.map((school) => (
            <School
              key={school.id}
              school={school}
              found={exports.get(school.id)!}
              skip={form.skips[school.id] ?? NOT_SKIPPED}
              reasonError={errorOf(reasonField(school.id))}
              refused={missing.has(school.id)}
              onSkip={(skip) => onSkip(school.id, skip)}
              onStartExport={() => onStartExport(school)}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

/** One school: what would go, and its export of the last 7 days or the reason it needs none. */
function School({
  school,
  found: { exportedAt, running },
  skip,
  reasonError,
  refused,
  onSkip,
  onStartExport,
}: {
  school: DeletionSchool;
  found: SchoolExport;
  skip: Skip;
  reasonError: string | undefined;
  /** The API refused the schedule because this school has neither. */
  refused: boolean;
  onSkip: (skip: Skip) => void;
  onStartExport: () => void;
}) {
  return (
    <li aria-label={school.name} className="flex flex-col gap-2 px-4 py-3">
      <p className="font-medium break-words">
        {school.name} <Mono className="text-caption text-ink-secondary">{school.code}</Mono>
      </p>
      <p className="text-caption text-ink-secondary tabular">
        {plural(school.students, 'student')} · {plural(school.staff, 'staff', 'staff')} ·{' '}
        {plural(school.guardians, 'parent')} · {plural(school.files, 'file')} (
        {formatFileSize(school.fileBytes)})
      </p>
      {exportedAt ? (
        <p className="text-body">Exported {formatInstant(exportedAt)}. The file is kept for 7 days.</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-body">{running ? 'An export is running.' : 'No export yet.'}</p>
            {running ? null : (
              <Button
                variant="secondary"
                size="sm"
                aria-label={`Start export of ${school.name}`}
                onClick={onStartExport}
              >
                Start export
              </Button>
            )}
          </div>
          <Checkbox
            label="The school does not want a copy"
            checked={skip.wanted}
            onChange={(event) => onSkip({ ...skip, wanted: event.target.checked })}
          />
          {skip.wanted ? (
            <Textarea
              label={`Why ${school.name} needs no copy`}
              requiredMark
              rows={2}
              maxLength={SKIP_REASON_MAX}
              value={skip.reason}
              onChange={(event) => onSkip({ ...skip, reason: event.target.value })}
              error={reasonError}
            />
          ) : null}
          {refused && !skip.wanted ? (
            <InlineAlert tone="error">
              Export this school first, or tick that it does not want a copy.
            </InlineAlert>
          ) : null}
        </>
      )}
    </li>
  );
}

const KEPT_REASONS: Record<DeletionPreview['peopleKept'][number]['reason'], string> = {
  platform_admin: 'a BravyNix admin',
  other_society: 'also in another Society',
};

function People({ preview }: { preview: DeletionPreview }) {
  return (
    <section aria-label="People" className="flex flex-col gap-2">
      <h3 className="text-h3 font-semibold">Logins</h3>
      <p className="text-body">
        {plural(preview.peopleRemoved, 'person', 'people')} will lose their login and their personal details.
      </p>
      {preview.peopleKept.length > 0 ? (
        <>
          <p className="text-body">
            {plural(preview.peopleKept.length, 'person', 'people')} will keep theirs:
          </p>
          <ul className="list-disc pl-5 text-body">
            {preview.peopleKept.map((person) => (
              <li key={person.id} className="break-words">
                {person.displayName}, {KEPT_REASONS[person.reason]}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}
