'use client';

import type { ReactNode } from 'react';
import { RequireSchoolUser } from '@/features/school/school-guard';
import { SchoolFrame } from '@/features/school/school-frame';

export default function SchoolFrameLayout({ children }: { children: ReactNode }) {
  return (
    <RequireSchoolUser withRole>{(me) => <SchoolFrame me={me}>{children}</SchoolFrame>}</RequireSchoolUser>
  );
}
