import type { Metadata } from 'next';
import { Suspense } from 'react';
import { FullPageSpinner } from '@/components/shell/full-page-spinner';
import { AiUsagePage } from '@/features/ai-usage/ai-usage-page';

export const metadata: Metadata = { title: 'AI usage' };

/** The list reads its page, search, sort and month from the URL, which a static export needs a Suspense boundary for. */
export default function AiUsageRoute() {
  return (
    <Suspense fallback={<FullPageSpinner />}>
      <AiUsagePage />
    </Suspense>
  );
}
