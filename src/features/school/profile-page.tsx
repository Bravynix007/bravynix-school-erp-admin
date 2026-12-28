'use client';

import { useMe } from '@/lib/auth/me';
import { ProfileScreen } from './profile-screen';

export function ProfilePage() {
  const { data } = useMe();
  // The frame draws a page only once it knows who is signed in.
  return data ? <ProfileScreen me={data} /> : null;
}
