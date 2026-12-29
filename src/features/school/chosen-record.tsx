'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';
import { EmptyState } from '@/components/ui/empty-state';
import { CardsSkeleton } from './cards-skeleton';

/**
 * The record the address names, such as `?id=` of an Institution. The ID is a query parameter, because the website is
 * a static export; each one starts its page afresh. `notFound` is said of an address that names none.
 */
export function ChosenRecord({
  notFound,
  children,
}: {
  notFound: string;
  children: (id: string) => ReactNode;
}) {
  return (
    // `useSearchParams` needs a Suspense boundary in a static export.
    <Suspense fallback={<CardsSkeleton />}>
      <FromAddress notFound={notFound}>{children}</FromAddress>
    </Suspense>
  );
}

function FromAddress({ notFound, children }: { notFound: string; children: (id: string) => ReactNode }) {
  const id = useSearchParams().get('id') || null;
  if (id === null) return <EmptyState title={notFound} />;
  return <div key={id}>{children(id)}</div>;
}
