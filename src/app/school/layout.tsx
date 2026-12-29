import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { SchoolRoot } from '@/features/school/school-root';

export const metadata: Metadata = {
  // Absolute, or the console's title template would be added to it.
  title: { absolute: 'Bravynix ERP', template: '%s · Bravynix ERP' },
  description: 'Bravynix ERP for schools',
};

export default function SchoolLayout({ children }: { children: ReactNode }) {
  return <SchoolRoot>{children}</SchoolRoot>;
}
