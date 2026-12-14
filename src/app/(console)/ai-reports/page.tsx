import type { Metadata } from 'next';
import { Suspense } from 'react';
import { FullPageSpinner } from '@/components/shell/full-page-spinner';
import { AiReportsPage } from '@/features/ai-reports/ai-reports-page';

export const metadata: Metadata = { title: 'AI reports' };

/** The queue reads its filters and the open report from the URL, which a static export needs a Suspense boundary for. */
export default function AiReportsRoute() {
  return (
    <Suspense fallback={<FullPageSpinner />}>
      <AiReportsPage />
    </Suspense>
  );
}
