import { describe, expect, it, vi } from 'vitest';
import type { ApiClient } from '@/lib/api/client';
import { createAuthApi } from './auth-api';

describe('AUTH-06', () => {
  const sent = async (context: { roleCode: number; societyId: string | null }) => {
    const client = { data: vi.fn() };
    await createAuthApi(client as unknown as ApiClient).switchRole(context);
    return client.data.mock.calls[0]![1].body;
  };

  it('names the Society of a role held in one, and none for a parent', async () => {
    await expect(sent({ roleCode: 2, societyId: 's1' })).resolves.toEqual({ roleCode: 2, societyId: 's1' });
    await expect(sent({ roleCode: 5, societyId: null })).resolves.toStrictEqual({ roleCode: 5 });
  });
});
