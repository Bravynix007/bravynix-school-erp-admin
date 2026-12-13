import type { Metadata } from 'next';
import { Suspense } from 'react';
import { FullPageSpinner } from '@/components/shell/full-page-spinner';
import { AuditLogPage } from '@/features/audit/audit-log-page';

export const metadata: Metadata = { title: 'Audit log' };

/** The log reads its filters from the URL, which a static export needs a Suspense boundary for. */
export default function AuditLog() {
  return (
    <Suspense fallback={<FullPageSpinner />}>
      <AuditLogPage />
    </Suspense>
  );
}
