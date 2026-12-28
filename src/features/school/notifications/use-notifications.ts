'use client';

import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';
import { ApiError } from '@/lib/api/api-error';
import { notificationsApi } from './notifications-api';
import type { NoticePage, PushSetting } from './types';

const UNREAD_KEY = ['school', 'unread-count'] as const;
const SETTINGS_KEY = ['school', 'notification-settings'] as const;
const inboxKey = (tab: number) => ['school', 'inbox', tab] as const;

/** The bell's number, read again every minute while the page is open and on coming back to it. */
export function useUnreadCount() {
  return useQuery({
    queryKey: UNREAD_KEY,
    queryFn: () => notificationsApi.unreadCount(),
    refetchInterval: 60_000,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
  });
}

/** One tab, a page at a time. Leaving the tab forgets it, so coming back reads it anew. */
export function useInbox(tab: number) {
  return useInfiniteQuery({
    queryKey: inboxKey(tab),
    queryFn: ({ pageParam }) => notificationsApi.inbox(tab, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    gcTime: 0,
  });
}

/** NTF-03: the notice on screen is shown as read once the server says so. */
export function useMarkRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id }: { tab: number; id: string }) => notificationsApi.markRead(id),
    onSuccess: (read, { tab }) => {
      queryClient.setQueryData<InfiniteData<NoticePage>>(inboxKey(tab), (data) =>
        data
          ? {
              ...data,
              pages: data.pages.map((page) => ({
                ...page,
                items: page.items.map((item) => (item.id === read.id ? read : item)),
              })),
            }
          : data,
      );
      void queryClient.invalidateQueries({ queryKey: UNREAD_KEY });
    },
    // Gone, such as cleared on the phone: the list is read again.
    onError: (error, { tab }) => {
      if (error instanceof ApiError && error.code === 'NOT_FOUND') {
        void queryClient.resetQueries({ queryKey: inboxKey(tab) });
      }
    },
  });
}

/** NTF-04 and NTF-05 on a whole tab, which is then read again: what it holds has moved. */
export function useChangeTab() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ tab, change }: { tab: number; change: 'markAllRead' | 'clear' }) =>
      notificationsApi[change](tab),
    onSettled: (_answer, _error, { tab }) =>
      Promise.all([
        queryClient.resetQueries({ queryKey: inboxKey(tab) }),
        queryClient.invalidateQueries({ queryKey: UNREAD_KEY }),
      ]),
  });
}

export function usePushSettings() {
  return useQuery({
    queryKey: SETTINGS_KEY,
    queryFn: () => notificationsApi.settings(),
    refetchOnMount: 'always',
  });
}

/** ME-06: the switch moves at once and goes back if the change is refused. */
export function useSetPush() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (setting: PushSetting) => notificationsApi.setPush(setting),
    onMutate: async (setting) => {
      await queryClient.cancelQueries({ queryKey: SETTINGS_KEY });
      const before = queryClient.getQueryData<PushSetting[]>(SETTINGS_KEY);
      queryClient.setQueryData<PushSetting[]>(SETTINGS_KEY, (settings) =>
        settings?.map((one) => (one.category === setting.category ? setting : one)),
      );
      return { before };
    },
    onSuccess: (settings) => queryClient.setQueryData(SETTINGS_KEY, settings),
    onError: (_error, _setting, context) => queryClient.setQueryData(SETTINGS_KEY, context?.before),
  });
}
