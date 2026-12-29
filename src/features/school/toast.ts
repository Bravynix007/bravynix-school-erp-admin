'use client';

import { useToast } from '@/components/ui/toast';
import { useWords } from '@/words/words';

/**
 * Says that something was done, with the close button named in the person's language. It is said on the next turn: the
 * dialog that did it has closed by then, and what is said under an open dialog is not read out.
 */
export function useSchoolToast(): (message: string) => void {
  const toast = useToast();
  const t = useWords();
  return (message) => {
    window.setTimeout(() => toast.success(message, { dismissLabel: t('dismiss') }));
  };
}
