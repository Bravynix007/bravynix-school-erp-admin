import { api, type ApiClient } from '@/lib/api/client';
import type { AppPlatform, AppVersion, UpdateAppVersionBody } from './types';

/** The calls PLT-57 and PLT-58 (API design 10.4l). */
export function createAppUpdatesApi(client: ApiClient = api) {
  const base = 'platform/app-versions';
  return {
    list: () => client.data<AppVersion[]>(base),
    set: (platform: AppPlatform, body: UpdateAppVersionBody) =>
      client.data<AppVersion>(`${base}/${platform}`, { method: 'PUT', body }),
  };
}

export const appUpdatesApi = createAppUpdatesApi();
