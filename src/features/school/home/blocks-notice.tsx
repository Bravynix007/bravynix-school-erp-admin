'use client';

import { InlineAlert } from '@/components/ui/inline-alert';
import type { RoleContext } from '@/lib/auth/auth-api';
import { ROLE } from '@/lib/auth/me';
import { formatInstant } from '@/lib/format/date';
import { useWords } from '@/words/words';
import { ReadFailed } from '../read-failed';
import { HomeSection } from './home-section';
import type { SocietyBlock } from './types';
import { useSocietyBlocks } from './use-home';

/** Says that the role in use is blocked, and who to ask. Only an Owner is told why, by {@link SocietyBlocks}. */
export function BlockedNotice({ active }: { active: RoleContext }) {
  const t = useWords();
  if (!active.isBlocked) return null;
  const society = active.societyName ?? '';
  return (
    <InlineAlert tone="error">
      {active.roleCode === ROLE.societyOwner
        ? t('blockedOwnersNotice', { society })
        : active.roleCode === ROLE.studentParent
          ? t('blockedParentNotice')
          : t('blockedStaffNotice', { society })}
    </InlineAlert>
  );
}

const TITLE = {
  owners: 'blockTitleOwners',
  staff: 'blockTitleStaff',
  students: 'blockTitleStudents',
} as const;

/** What is blocked in the Owner's Society and why (SOC-02). Nothing shows while nothing is blocked. */
export function SocietyBlocks({ societyName }: { societyName: string }) {
  const t = useWords();
  const blocks = useSocietyBlocks();
  if (blocks.isError && !blocks.data)
    return <ReadFailed error={blocks.error} onRetry={() => void blocks.refetch()} />;
  if (!blocks.data?.length) return null;
  const title = (block: SocietyBlock) =>
    block.section === 'owners'
      ? t('blockTitleOwners')
      : t(TITLE[block.section] as 'blockTitleStaff', { institution: block.institutionName ?? '' });
  return (
    <HomeSection title={t('blocksTitle', { society: societyName })}>
      {blocks.data.map((block) => (
        <div key={block.id}>
          <h3 className="text-body font-semibold break-words">{title(block)}</h3>
          <p className="text-body break-words">{t('blockReason', { reason: block.reason })}</p>
          <p className="text-caption text-ink-secondary">
            {t('blockedOn', { date: formatInstant(block.blockedAt) })}
          </p>
        </div>
      ))}
    </HomeSection>
  );
}
