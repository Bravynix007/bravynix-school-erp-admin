'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { appUpdatesApi } from './app-updates-api';
import type { AppPlatform, UpdateAppVersionBody } from './types';

export const appUpdateKeys = { all: ['app-updates'] as const };

export function useAppVersions() {
  return useQuery({ queryKey: appUpdateKeys.all, queryFn: () => appUpdatesApi.list() });
}

export function useSetAppVersion(platform: AppPlatform) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateAppVersionBody) => appUpdatesApi.set(platform, body),
    onSuccess: () => client.invalidateQueries({ queryKey: appUpdateKeys.all }),
  });
}
