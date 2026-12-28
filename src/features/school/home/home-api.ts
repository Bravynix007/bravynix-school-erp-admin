import { api, type ApiClient } from '@/lib/api/client';
import { ApiError } from '@/lib/api/api-error';
import type { Home, HomeCards, HomeScope, SocietyBlock } from './types';

/** What the Home page reads besides the Institutions: HOME-01 and, for an Owner, SOC-02. */
export function createHomeApi(client: ApiClient = api) {
  return {
    async home(scope: HomeScope): Promise<Home> {
      const envelope = await client.request<HomeCards>('home', { query: { ...scope } });
      if (!envelope.data) {
        throw new ApiError(500, 'UNEXPECTED_RESPONSE', 'Something went wrong', envelope.requestId);
      }
      const meta = envelope.meta as { failedCards?: string[] } | null;
      return { cards: envelope.data, isPartial: (meta?.failedCards?.length ?? 0) > 0 };
    },
    societyBlocks() {
      return client.data<SocietyBlock[]>('society/access-blocks');
    },
  };
}

export const homeApi = createHomeApi();
