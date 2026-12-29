'use client';

import { useMe } from '@/lib/auth/me';
import { HomeScreen } from './home-screen';

export function HomePage() {
  const { data } = useMe();
  // The frame draws a page only once it knows who is signed in.
  return data ? <HomeScreen me={data} /> : null;
}
