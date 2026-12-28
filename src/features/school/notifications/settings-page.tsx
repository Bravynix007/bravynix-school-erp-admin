'use client';

import { useMe } from '@/lib/auth/me';
import { SettingsScreen } from './settings-screen';

export function SettingsPage() {
  const { data } = useMe();
  const role = data?.session.activeContext?.roleCode;
  return role ? <SettingsScreen roleCode={role} /> : null;
}
