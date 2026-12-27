import type { Column } from '@/components/ui/data-table';
import type { KeyValueItem } from '@/components/ui/key-value-list';
import { formatCount } from '@/lib/format/count';
import type { HeadCounts } from './types';

/** The Students and Staff columns of a list of Societies or Institutions; `wideOnly` as on a `Column`. */
export function headCountColumns<Row extends HeadCounts>(wideOnly = false): Column<Row>[] {
  return [
    {
      key: 'students',
      header: 'Students',
      align: 'end',
      wideOnly,
      cell: (row) => <span className="tabular">{formatCount(row.activeStudents)}</span>,
    },
    {
      key: 'staff',
      header: 'Staff',
      align: 'end',
      wideOnly,
      cell: (row) => <span className="tabular">{formatCount(row.activeStaff)}</span>,
    },
  ];
}

/** The two figures as one line under a name, where a list has no room for the `wideOnly` columns. */
export function HeadCountLine({ counts }: { counts: HeadCounts }) {
  // A figure stays with its word: the line breaks only at the dot.
  return (
    <span className="hidden text-caption text-ink-secondary tabular md:max-xl:block">
      {formatCount(counts.activeStudents)}&nbsp;{counts.activeStudents === 1 ? 'student' : 'students'} ·{' '}
      {formatCount(counts.activeStaff)}&nbsp;staff
    </span>
  );
}

/** The same two figures on a profile. `leftOut` says a deactivated Institution's people are not in these totals. */
export function headCountItems(counts: HeadCounts, leftOut = false): KeyValueItem[] {
  const note = leftOut ? ', not counting deactivated Institutions' : '';
  return [
    { label: 'Active students', value: `${formatCount(counts.activeStudents)}${note}` },
    { label: 'Active staff', value: `${formatCount(counts.activeStaff)}${note}` },
  ];
}
