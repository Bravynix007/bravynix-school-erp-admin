'use client';

import { HomeScreen } from '@/features/school/home/home-screen';
import { useMe } from '@/lib/auth/me';

export default function HomePage() {
  const { data } = useMe();
  // The frame draws a page only once it knows who is signed in.
  return data ? <HomeScreen me={data} /> : null;
}
