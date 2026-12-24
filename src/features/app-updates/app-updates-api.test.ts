import { describe, expect, it, vi } from 'vitest';
import type { ApiClient } from '@/lib/api/client';
import { createAppUpdatesApi } from './app-updates-api';

describe('appUpdatesApi', () => {
  it('reads both platforms and puts one of them', async () => {
    const data = vi.fn().mockResolvedValue([]);
    const api = createAppUpdatesApi({ data } as unknown as ApiClient);
    await api.list();
    expect(data).toHaveBeenCalledWith('platform/app-versions');
    const body = { version: 2, minimumVersion: null, updateUrl: null };
    await api.set(2, body);
    expect(data).toHaveBeenCalledWith('platform/app-versions/2', { method: 'PUT', body });
  });
});
