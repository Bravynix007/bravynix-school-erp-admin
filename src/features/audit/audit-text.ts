import type { StatusTone } from '@/components/ui/status-chip';
import type { FieldChange } from '@/components/ui/audit-diff';
import type { AuditOutcome } from './types';

/** `area.verb`, as the API writes and accepts it (API design 9.2). */
const ACTION = /^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/;

/** Whether a typed action can go to the API as a filter. */
export function isActionCode(value: string): boolean {
  return value.length >= 3 && value.length <= 60 && ACTION.test(value);
}

/** "owner.add" → "Owner add"; the code itself is shown beside it, in mono. */
export function actionText(action: string): string {
  const words = action.replaceAll('.', ' ').replaceAll('_', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const ROLES: Record<number, string> = {
  1: 'Super Admin',
  2: 'Society Owner',
  3: 'Institution Admin',
  4: 'Teacher or staff',
  5: 'Parent',
};

export const ROLE_OPTIONS = Object.entries(ROLES).map(([value, label]) => ({ value, label }));

export function roleName(code: number | null): string | null {
  return code === null ? null : (ROLES[code] ?? null);
}

export const OUTCOMES: Record<AuditOutcome, { label: string; tone: StatusTone }> = {
  1: { label: 'Success', tone: 'success' },
  2: { label: 'Denied', tone: 'warning' },
  3: { label: 'Failed', tone: 'error' },
};

export type DateRange = 'today' | '7d' | '30d' | 'custom';

export const RANGE_OPTIONS: { value: DateRange; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: 'custom', label: 'Choose dates' },
];

/** `YYYY-MM-DD` moved by whole days, with no time zone in the way. */
export function addDays(day: string, days: number): string {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(Date.UTC(year!, month! - 1, date! + days)).toISOString().slice(0, 10);
}

/** The days a range covers, ending today. A custom range is what was typed; an unfinished one narrows nothing. */
export function rangeDays(
  range: DateRange | '',
  today: string,
  custom: { from: string; to: string },
): { from?: string; to?: string } {
  const day = /^\d{4}-\d{2}-\d{2}$/;
  switch (range) {
    case 'today':
      return { from: today, to: today };
    case '7d':
      return { from: addDays(today, -6), to: today };
    case '30d':
      return { from: addDays(today, -29), to: today };
    case 'custom':
      return {
        ...(day.test(custom.from) ? { from: custom.from } : {}),
        ...(day.test(custom.to) ? { to: custom.to } : {}),
      };
    default:
      return {};
  }
}

function show(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  return typeof value === 'string' ? value : JSON.stringify(value);
}

/**
 * Before and after as one row per field that changed (API design 20.3). A create has no before and a delete no
 * after, so one side of each row is empty. Values that are not an object are shown as one unnamed value.
 */
export function fieldChanges(oldValues: unknown, newValues: unknown): FieldChange[] {
  const asObject = (value: unknown): Record<string, unknown> | null =>
    typeof value === 'object' && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  const before = asObject(oldValues);
  const after = asObject(newValues);
  if (before === null && after === null) {
    if (oldValues == null && newValues == null) return [];
    return [{ field: 'Value', before: show(oldValues), after: show(newValues) }];
  }
  const fields = [...new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])];
  return fields.map((field) => ({
    field,
    before: show(before?.[field]),
    after: show(after?.[field]),
  }));
}
