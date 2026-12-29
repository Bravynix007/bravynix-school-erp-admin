'use client';

import { InlineAlert } from '@/components/ui/inline-alert';
import { useWords } from '@/words/words';

/** Over what was read earlier, when reading it again failed: it stays on screen, and may be out of date. */
export function RefreshFailed() {
  const t = useWords();
  return <InlineAlert tone="warning">{t('homeRefreshFailed')}</InlineAlert>;
}
