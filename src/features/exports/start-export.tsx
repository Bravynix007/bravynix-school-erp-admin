'use client';

import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { START_EXPORT_OVERRIDES } from './exports-copy';
import { StartExportDialog } from './start-export-dialog';
import { useStartExport } from './use-exports';

/**
 * The dialog that starts a full export of one Institution and sends it (PLT-38). Mounted only while open, so each
 * opening is a fresh form with no old refusal on it.
 */
export function StartExport({
  institutionId,
  institutionName,
  onClose,
  onStarted,
}: {
  institutionId: string;
  institutionName: string;
  onClose: () => void;
  onStarted: () => void;
}) {
  const start = useStartExport(institutionId);
  const attempt = useGuardedWrite();
  return (
    <StartExportDialog
      institutionName={institutionName}
      write={{ pending: start.isPending, error: start.error, overrides: START_EXPORT_OVERRIDES }}
      onEdit={() => {
        if (start.isError) start.reset();
      }}
      onClose={onClose}
      onSubmit={(body, key) => attempt((settled) => start.mutate({ body, key }, settled), onStarted)}
    />
  );
}
