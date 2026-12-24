'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { messagesApi } from './messages-api';
import type { SendMessageBody } from './types';

export const messageKeys = {
  all: ['messages'] as const,
  list: (page: number, limit: number) => [...messageKeys.all, 'list', page, limit] as const,
};

export function useMessageList(page: number, limit: number) {
  return useQuery({
    queryKey: messageKeys.list(page, limit),
    queryFn: () => messagesApi.list(page, limit),
    placeholderData: keepPreviousData,
  });
}

/** The list is read again however the send ends: one that failed part way has still been recorded. */
export function useSendMessage() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ body, idempotencyKey }: { body: SendMessageBody; idempotencyKey: string }) =>
      messagesApi.send(body, idempotencyKey),
    onSettled: () => client.invalidateQueries({ queryKey: messageKeys.all }),
  });
}
