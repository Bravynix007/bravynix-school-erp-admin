import type { Column } from '@/components/ui/data-table';
import type { KeyValueItem } from '@/components/ui/key-value-list';
import { formatCount } from '@/lib/format/count';
import type { HeadCounts } from './types';

/** The Students and Staff columns of a list of Societies or Institutions. */
export function headCountColumns<Row extends HeadCounts>(): Column<Row>[] {
  return [
    {
      key: 'students',
      header: 'Students',
      align: 'end',
      cell: (row) => <span className="tabular">{formatCount(row.activeStudents)}</span>,
    },
    {
      key: 'staff',
      header: 'Staff',
      align: 'end',
      cell: (row) => <span className="tabular">{formatCount(row.activeStaff)}</span>,
    },
  ];
}

/** The same two figures on a profile. `leftOut` says a deactivated Institution's people are not in these totals. */
export function headCountItems(counts: HeadCounts, leftOut = false): KeyValueItem[] {
  const note = leftOut ? ', not counting deactivated Institutions' : '';
  return [
    { label: 'Active students', value: `${formatCount(counts.activeStudents)}${note}` },
    { label: 'Active staff', value: `${formatCount(counts.activeStaff)}${note}` },
  ];
}
