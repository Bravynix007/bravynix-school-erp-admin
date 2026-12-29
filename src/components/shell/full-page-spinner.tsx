'use client';

import { Spinner } from '@/components/ui/spinner';
import { useWords } from '@/words/words';

export function FullPageSpinner() {
  const t = useWords();
  return (
    <div role="status" className="flex min-h-dvh items-center justify-center text-primary">
      <Spinner size={28} />
      <span className="sr-only">{t('loading')}</span>
    </div>
  );
}
