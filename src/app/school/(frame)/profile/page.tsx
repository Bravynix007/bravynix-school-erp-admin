'use client';

import { ProfileScreen } from '@/features/school/profile-screen';
import { useMe } from '@/lib/auth/me';

export default function ProfilePage() {
  const { data } = useMe();
  // The frame draws a page only once it knows who is signed in.
  return data ? <ProfileScreen me={data} /> : null;
}
