'use client';

import { IconChecks, IconSettings, IconTrash } from '@tabler/icons-react';
import { useState } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorBanner } from '@/components/ui/error-banner';
import { LinkButton } from '@/components/ui/link-button';
import { TabPanel, Tabs } from '@/components/ui/tabs';
import { useWords } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { schoolErrorMessage } from '../errors';
import { ReadFailed } from '../read-failed';
import { inboxTabs, TAB_TITLES, type InboxTab } from './by-role';
import { NoticeRow } from './notice-row';
import { useChangeTab, useInbox, useMarkRead } from './use-notifications';

/** The inbox (PRD 7.17): the person's notices by tab, newest first, with mark all read and clear all. */
export function InboxScreen({ roleCode }: { roleCode: number }) {
  const t = useWords();
  const tabs = inboxTabs(roleCode);
  const [tab, setTab] = useState<InboxTab>(tabs[0]!);
  const [confirming, setConfirming] = useState(false);
  const inbox = useInbox(tab);
  const markRead = useMarkRead();
  const change = useChangeTab();

  const notices = inbox.data?.pages.flatMap((page) => page.items) ?? [];
  const busy = change.isPending;
  const canMarkRead = !busy && notices.some((notice) => !notice.isRead);
  const canClear = !busy && notices.length > 0;
  const refused = change.error ?? markRead.error;

  function show(next: InboxTab) {
    // A refusal belongs to the tab it happened on.
    change.reset();
    markRead.reset();
    setTab(next);
  }

  return (
    <>
      <PageHeader
        title={t('inboxTitle')}
        actions={
          <>
            <LinkButton
              href="/school/notifications/settings"
              variant="secondary"
              size="sm"
              icon={<IconSettings size={16} aria-hidden="true" />}
            >
              {t('inboxSettings')}
            </LinkButton>
            <Button
              variant="secondary"
              size="sm"
              icon={<IconChecks size={16} aria-hidden="true" />}
              aria-disabled={!canMarkRead}
              onClick={() => change.mutate({ tab, change: 'markAllRead' })}
            >
              {t('inboxMarkAllRead')}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              icon={<IconTrash size={16} aria-hidden="true" />}
              aria-disabled={!canClear}
              onClick={() => setConfirming(true)}
            >
              {t('inboxClear')}
            </Button>
          </>
        }
      />
      <div className="max-w-3xl">
        <Tabs
          idPrefix="inbox"
          label={t('inboxTitle')}
          items={tabs.map((one) => ({ value: String(one), label: t(TAB_TITLES[one]) }))}
          value={String(tab)}
          onChange={(value) => show(Number(value) as InboxTab)}
        />
        {tabs.map((one) => (
          <TabPanel key={one} idPrefix="inbox" value={String(one)} active={one === tab}>
            <div className="flex flex-col gap-3">
              {refused ? <ErrorBanner message={schoolErrorMessage(t, refused)} /> : null}
              {inbox.isPending ? <CardsSkeleton /> : null}
              {inbox.isError && !inbox.data ? (
                <ReadFailed error={inbox.error} onRetry={() => void inbox.refetch()} />
              ) : null}
              {inbox.data && notices.length === 0 ? (
                <EmptyState title={t('inboxEmptyTitle')} description={t('inboxEmptyMessage')} />
              ) : null}
              {notices.length > 0 ? (
                <ul className="divide-y divide-line-subtle rounded-xl border border-line bg-surface">
                  {notices.map((notice) => (
                    <NoticeRow
                      key={notice.id}
                      notice={notice}
                      onRead={() => markRead.mutate({ tab, id: notice.id })}
                    />
                  ))}
                </ul>
              ) : null}
              {inbox.isFetchNextPageError ? (
                <ErrorBanner message={schoolErrorMessage(t, inbox.error)} />
              ) : null}
              {inbox.hasNextPage ? (
                <Button
                  variant="secondary"
                  className="self-center"
                  loading={inbox.isFetchingNextPage}
                  aria-disabled={busy}
                  onClick={() => void inbox.fetchNextPage()}
                >
                  {inbox.isFetchNextPageError ? t('retry') : t('inboxLoadMore')}
                </Button>
              ) : null}
            </div>
          </TabPanel>
        ))}
      </div>
      <ConfirmDialog
        open={confirming}
        tone="danger"
        title={t('inboxClearTitle')}
        consequence={t('inboxClearMessage', { tab: t(TAB_TITLES[tab]) })}
        confirmLabel={t('inboxClearConfirm')}
        cancelLabel={t('cancel')}
        loading={busy}
        onConfirm={() => change.mutate({ tab, change: 'clear' }, { onSettled: () => setConfirming(false) })}
        onCancel={() => setConfirming(false)}
      />
    </>
  );
}
