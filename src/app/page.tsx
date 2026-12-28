'use client';

import { RequireAudience } from '@/features/auth/require-audience';
import { WordsProvider } from '@/words/words';

/** `/` is nobody's page: it sends each person to their own, or to sign-in. */
export default function IndexPage() {
  return (
    <WordsProvider>
      <RequireAudience allows={() => false}>{() => null}</RequireAudience>
    </WordsProvider>
  );
}
