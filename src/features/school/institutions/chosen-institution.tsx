'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';
import { EmptyState } from '@/components/ui/empty-state';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';

/**
 * The Institution the address names. The ID is a query parameter, because the website is a static export; each one
 * starts its page afresh.
 */
export function ChosenInstitution({ children }: { children: (id: string) => ReactNode }) {
  return (
    // `useSearchParams` needs a Suspense boundary in a static export.
    <Suspense fallback={<CardsSkeleton />}>
      <FromAddress>{children}</FromAddress>
    </Suspense>
  );
}

function FromAddress({ children }: { children: (id: string) => ReactNode }) {
  const t = useWords();
  const id = useSearchParams().get('id') || null;
  if (id === null) return <EmptyState title={t('errorInstitutionNotFound')} />;
  return <div key={id}>{children(id)}</div>;
}
