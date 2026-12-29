'use client';

import { useToast } from '@/components/ui/toast';
import { useWords } from '@/words/words';

/** Says that something was done, with the close button named in the person's language. */
export function useSchoolToast(): (message: string) => void {
  const toast = useToast();
  const t = useWords();
  return (message) => toast.success(message, { dismissLabel: t('dismiss') });
}
