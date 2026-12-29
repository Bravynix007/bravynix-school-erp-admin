'use client';

import { useEndedMessage } from './ended-message';
import { RequireAudience } from './require-audience';

/** Nobody's page: it sends each person to their own, or to sign-in. */
export function StartPage() {
  const endedMessage = useEndedMessage();
  return (
    <RequireAudience allows={() => false} endedMessage={endedMessage}>
      {() => null}
    </RequireAudience>
  );
}
