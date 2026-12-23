import { RUN_STATUS_LABEL, inProgress, type RunStatus } from '@/lib/api/operations';
import { Spinner } from './spinner';
import { StatusChip, statusTone } from './status-chip';

/** The state of a long job in words, its fixed tone (DESIGN.md 5) and a spinner while it is Queued or Running. */
export function OperationStatusChip({ runStatus }: { runStatus: RunStatus }) {
  const label = RUN_STATUS_LABEL[runStatus];
  return (
    <StatusChip
      tone={statusTone.operation[label]}
      label={label}
      icon={inProgress(runStatus) ? <Spinner size={12} /> : undefined}
    />
  );
}
