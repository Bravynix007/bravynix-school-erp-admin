'use client';

import { StartPage } from '@/features/auth/start-page';
import { WordsProvider } from '@/words/words';

/** `/` is nobody's page: it sends each person to their own, or to sign-in. */
export default function IndexPage() {
  return (
    <WordsProvider>
      <StartPage />
    </WordsProvider>
  );
}
