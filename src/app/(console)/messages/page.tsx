import type { Metadata } from 'next';
import { Suspense } from 'react';
import { FullPageSpinner } from '@/components/shell/full-page-spinner';
import { MessagesPage } from '@/features/messages/messages-page';

export const metadata: Metadata = { title: 'Messages' };

/** The list reads its page from the URL, which a static export needs a Suspense boundary for. */
export default function Messages() {
  return (
    <Suspense fallback={<FullPageSpinner />}>
      <MessagesPage />
    </Suspense>
  );
}
