'use client';

import { PageHeader } from '@/components/shell/page-header';
import { SignOutButton } from '@/components/shell/top-bar-frame';
import { EntityAvatar } from '@/components/ui/entity-avatar';
import { KeyValueList } from '@/components/ui/key-value-list';
import { LinkButton } from '@/components/ui/link-button';
import type { Me } from '@/lib/auth/auth-api';
import { ROLE } from '@/lib/auth/me';
import { useWords } from '@/words/words';
import { AccountLanguageSelect } from './account-language';
import { displayName } from './display-name';
import { roleTitle } from './roles';
import { RoleSwitcher } from './role-switcher';

/** Who is signed in, the role in use, the language, switching role and log out (PRD 6.3). */
export function ProfileScreen({ me }: { me: Me }) {
  const t = useWords();
  const name = displayName(me);
  const active = me.session.activeContext;
  return (
    <>
      <PageHeader title={t('profileTitle')} />
      <div className="max-w-2xl rounded-xl border border-line bg-surface p-6">
        <div className="mb-6 flex items-center gap-3">
          <EntityAvatar name={name} size="lg" decorative />
          <p className="min-w-0 text-h2 font-semibold break-words">{name}</p>
        </div>
        <KeyValueList
          items={[
            { label: t('profileEmail'), value: me.person.email },
            ...(active ? [{ label: t('profileRole'), value: roleTitle(t, active.roleCode) }] : []),
            ...(active?.societyName ? [{ label: t('profileSociety'), value: active.societyName }] : []),
          ]}
        />
        <dl className="mt-4">
          <dt className="mb-1 text-caption text-ink-secondary">{t('languageTitle')}</dt>
          <dd>
            <AccountLanguageSelect />
          </dd>
        </dl>
        {active?.roleCode === ROLE.teacherStaff && active.staffMemberId ? (
          <div className="mt-4 flex flex-col items-start gap-1">
            <LinkButton variant="secondary" href="/school/my-details">
              {t('staffOwnTitle')}
            </LinkButton>
            <p className="text-caption text-ink-secondary">{t('staffOwnDetail')}</p>
          </div>
        ) : null}
        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-line-subtle pt-6">
          {me.contexts.length > 1 ? <RoleSwitcher me={me}>{t('switchRole')}</RoleSwitcher> : null}
          <SignOutButton label={t('logOut')} failedMessage={t('errorNetwork')} />
        </div>
      </div>
    </>
  );
}
