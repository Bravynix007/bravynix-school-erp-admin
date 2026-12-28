'use client';

import { useRouter } from 'next/navigation';
import { AuthFrame } from '@/components/shell/auth-frame';
import { SignOutButton } from '@/components/shell/top-bar-frame';
import type { Me } from '@/lib/auth/auth-api';
import { SCHOOL_HOME } from '@/lib/auth/me';
import { useWords } from '@/words/words';
import { useAccountLanguage } from './account-language';
import { RoleChoices } from './role-choices';

/** After sign-in with more than one role, or none: which one to act as (PRD 4). */
export function ChooseRole({ me }: { me: Me }) {
  useAccountLanguage(me.person.preferredLanguage);
  const t = useWords();
  const router = useRouter();
  const none = me.contexts.length === 0;
  return (
    <AuthFrame>
      <div className="flex flex-col gap-5">
        <div>
          <h1 className="text-h2 font-semibold">{t(none ? 'noRoleTitle' : 'chooseRoleTitle')}</h1>
          <p className="mt-1 text-body text-ink-secondary">{t(none ? 'noRoleBody' : 'chooseRoleSubtitle')}</p>
        </div>
        {none ? null : <RoleChoices me={me} onChosen={() => router.replace(SCHOOL_HOME)} />}
        <div className="flex flex-wrap items-center gap-3">
          <SignOutButton label={t('logOut')} failedMessage={t('errorNetwork')} />
        </div>
      </div>
    </AuthFrame>
  );
}
