import { IconUserCircle } from '@tabler/icons-react';
import type { NavGroup } from '@/config/navigation';
import type { Translate } from '@/words/words';

/** The school sidebar. A page is listed once its area is complete (PRD 6.5). */
export function schoolNavigation(t: Translate): NavGroup[] {
  return [{ items: [{ label: t('profileTitle'), href: '/school/profile', icon: IconUserCircle }] }];
}
