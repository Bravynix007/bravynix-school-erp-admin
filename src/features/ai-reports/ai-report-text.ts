import type { StatusTone } from '@/components/ui/status-chip';
import { statusTone } from '@/components/ui/status-chip';

export const REASONS: Record<number, string> = {
  1: 'Wrong answer',
  2: 'Suspicious or unsafe',
  3: 'Other',
};

export const reasonName = (reason: number): string => REASONS[reason] ?? 'Unknown';

export type ReportStatusName = keyof typeof statusTone.aiReport;

const STATUSES: Record<number, ReportStatusName> = { 1: 'New', 2: 'In review', 3: 'Resolved' };

export const STATUS_OPTIONS = [
  { value: '1', label: 'New' },
  { value: '2', label: 'In review' },
  { value: '3', label: 'Resolved' },
];

export function statusName(status: number): ReportStatusName {
  return STATUSES[status] ?? 'New';
}

export const statusToneOf = (status: number): StatusTone => statusTone.aiReport[statusName(status)];

/** The longest resolution note the API takes (API design 10.28). */
export const NOTE_LIMIT = 2000;

/** What the operator reads for the codes PLT-35 and PLT-36 can return, beyond the shared copy. */
export const REPORT_ERROR_COPY: Record<string, string> = {
  NOT_FOUND: 'This report no longer exists.',
  INVALID_STATE:
    'This report has already moved on and cannot be changed this way. Reload to see where it stands.',
};
