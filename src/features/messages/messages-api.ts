import { api, type ApiClient } from '@/lib/api/client';
import { getPage, type Page } from '@/lib/api/lists';
import type { Message, SendMessageBody, SentMessage } from './types';

/** The calls PLT-55 and PLT-56 (API design 10.4k). */
export function createMessagesApi(client: ApiClient = api) {
  const base = 'platform/messages';
  return {
    list: (page: number, limit: number): Promise<Page<Message>> =>
      getPage<Message>(base, { page, limit }, client),
    /** One key for one message: a retry of the same form sends it again, so nobody is told twice. */
    send: (body: SendMessageBody, idempotencyKey: string) =>
      client.data<SentMessage>(base, { method: 'POST', body, idempotencyKey }),
  };
}

export const messagesApi = createMessagesApi();
