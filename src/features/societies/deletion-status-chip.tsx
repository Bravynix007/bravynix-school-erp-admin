import { StatusChip, statusTone } from '@/components/ui/status-chip';
import { DeletionStatus } from './types';

const LABELS = {
  [DeletionStatus.Scheduled]: 'Deletion scheduled',
  [DeletionStatus.Deleting]: 'Deleting',
  [DeletionStatus.Deleted]: 'Deleted',
} as const;

type Label = (typeof LABELS)[keyof typeof LABELS];

/** Where a Society's deletion stands, as a chip; nothing while there is none. */
export function DeletionStatusChip({ record }: { record: { deletionStatus: number } }) {
  const label: Label | undefined = LABELS[record.deletionStatus as keyof typeof LABELS];
  return label ? <StatusChip tone={statusTone.deletion[label]} label={label} /> : null;
}
