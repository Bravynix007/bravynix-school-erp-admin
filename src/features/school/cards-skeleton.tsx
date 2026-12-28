'use client';

import { Skeleton } from '@/components/ui/skeleton';
import { useWords } from '@/words/words';

/** The shape of a school page's cards while they are read, announced once. */
export function CardsSkeleton() {
  const t = useWords();
  return (
    <div role="status" aria-busy="true" className="flex flex-col gap-4">
      <span className="sr-only">{t('loading')}</span>
      <Skeleton className="h-32 w-full" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-24 w-full" />
    </div>
  );
}
