'use client';

import { Breadcrumbs, type Crumb } from '@/components/ui/breadcrumbs';
import { useWords } from '@/words/words';

/** The way back from a page under School setup → Institutions. */
export function InstitutionTrail({ items }: { items: Crumb[] }) {
  const t = useWords();
  return (
    <Breadcrumbs
      label={t('webBreadcrumb')}
      items={[{ label: t('institutionsTitle'), href: '/school/institutions' }, ...items]}
    />
  );
}
