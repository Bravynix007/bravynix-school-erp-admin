'use client';

import { useMe } from '@/lib/auth/me';
import { InboxScreen } from './inbox-screen';

export function InboxPage() {
  const { data } = useMe();
  const role = data?.session.activeContext?.roleCode;
  // The frame draws a page only once it knows who is signed in; another role starts its own inbox.
  return role ? <InboxScreen key={role} roleCode={role} /> : null;
}
