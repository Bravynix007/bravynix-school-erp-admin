'use client';

import { IconChevronRight } from '@tabler/icons-react';
import { ErrorBanner } from '@/components/ui/error-banner';
import { Spinner } from '@/components/ui/spinner';
import { StatusChip } from '@/components/ui/status-chip';
import type { Me, RoleContext } from '@/lib/auth/auth-api';
import { useSwitchRole } from '@/lib/auth/me';
import { cn } from '@/lib/cn';
import { useWords } from '@/words/words';
import { roleErrorMessage, roleTitle, sameRole } from './roles';

/** The person's roles, one button each. `onChosen` runs once the session acts as the one picked. */
export function RoleChoices({ me, onChosen }: { me: Me; onChosen(): void }) {
  const t = useWords();
  const switchRole = useSwitchRole(onChosen);
  const active = me.session.activeContext;
  const choose = (context: RoleContext) =>
    sameRole(context, active) ? onChosen() : switchRole.mutate(context);

  return (
    <div className="flex flex-col gap-3">
      {switchRole.error ? <ErrorBanner message={roleErrorMessage(t, switchRole.error)} /> : null}
      <ul className="flex flex-col gap-2">
        {me.contexts.map((context) => {
          const current = sameRole(context, active);
          const choosing = switchRole.isPending && sameRole(context, switchRole.variables);
          return (
            <li key={`${context.roleCode}:${context.societyId ?? ''}`}>
              <button
                type="button"
                aria-current={current ? 'true' : undefined}
                aria-busy={choosing || undefined}
                disabled={switchRole.isPending}
                onClick={() => choose(context)}
                className={cn(
                  'flex w-full items-center gap-3 rounded-lg border bg-surface p-4 text-left transition-colors hover:bg-sunken disabled:cursor-not-allowed',
                  current ? 'border-primary' : 'border-line',
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-body font-semibold break-words">
                    {roleTitle(t, context.roleCode)}
                  </span>
                  {context.societyName ? (
                    <span className="block text-caption break-words text-ink-secondary">
                      {context.societyName}
                    </span>
                  ) : null}
                  {context.isBlocked ? (
                    <StatusChip tone="error" label={t('roleBlocked')} className="mt-1" />
                  ) : current ? (
                    <span className="mt-1 block text-label font-medium text-primary">{t('roleCurrent')}</span>
                  ) : null}
                </span>
                {choosing ? (
                  <Spinner size={20} />
                ) : (
                  <IconChevronRight size={20} aria-hidden="true" className="shrink-0 text-ink-secondary" />
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
