'use client';

import { IconArrowLeft } from '@tabler/icons-react';
import { useId } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { ErrorBanner } from '@/components/ui/error-banner';
import { LinkButton } from '@/components/ui/link-button';
import { Switch } from '@/components/ui/switch';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { schoolErrorMessage } from '../errors';
import { ReadFailed } from '../read-failed';
import { categoriesOf, CATEGORIES, type Category } from './by-role';
import { usePushSettings, useSetPush } from './use-notifications';

/** Which of the role's notifications send an alert to the phone (PRD 10). One switched off still reaches the inbox. */
export function SettingsScreen({ roleCode }: { roleCode: number }) {
  const t = useWords();
  const settings = usePushSettings();
  const save = useSetPush();
  return (
    <>
      <PageHeader
        breadcrumb={
          <LinkButton
            href="/school/notifications"
            variant="tertiary"
            size="sm"
            icon={<IconArrowLeft size={16} aria-hidden="true" />}
          >
            {t('back')}
          </LinkButton>
        }
        title={t('notificationSettingsTitle')}
        meta={t('notificationSettingsIntro')}
      />
      <div className="flex max-w-2xl flex-col gap-3">
        {save.error ? <ErrorBanner message={schoolErrorMessage(t, save.error)} /> : null}
        {settings.isPending ? <CardsSkeleton /> : null}
        {settings.isError && !settings.data ? (
          <ReadFailed error={settings.error} onRetry={() => void settings.refetch()} />
        ) : null}
        {settings.data ? (
          <ul className="divide-y divide-line-subtle rounded-xl border border-line bg-surface px-5">
            {categoriesOf(roleCode).map((category) => (
              <SettingRow
                key={category}
                category={category}
                // One the server does not name is on.
                on={settings.data.find((one) => one.category === category)?.pushEnabled ?? true}
                saving={save.isPending}
                onChange={(pushEnabled) => save.mutate({ category, pushEnabled })}
              />
            ))}
          </ul>
        ) : null}
      </div>
    </>
  );
}

function SettingRow({
  category,
  on,
  saving,
  onChange,
}: {
  category: Category;
  on: boolean;
  saving: boolean;
  onChange: (on: boolean) => void;
}) {
  const t = useWords();
  const detail = useId();
  return (
    <li className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0 wrap-anywhere">
        <p className="text-body font-medium">{t(CATEGORIES[category].title)}</p>
        <p id={detail} className="text-caption text-ink-secondary">
          {t(CATEGORIES[category].detail)}
        </p>
      </div>
      <Switch
        hideLabel
        label={t(CATEGORIES[category].title)}
        describedBy={detail}
        // One change at a time, so an answer never overwrites a newer one.
        disabled={saving}
        checked={on}
        onChange={onChange}
      />
    </li>
  );
}
