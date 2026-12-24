import type { Stamped } from '@/lib/api/envelope';

/** The phones the version gate knows (API design 10.4l): 1 Android, 2 iOS. */
export type AppPlatform = 1 | 2;

/** A platform's forced update as PLT-57 lists it; `minimumVersion` null forces nothing. */
export interface AppVersion extends Omit<Stamped, 'id'> {
  platform: AppPlatform;
  minimumVersion: string | null;
  updateUrl: string | null;
  version: number;
}

export interface UpdateAppVersionBody {
  version: number;
  minimumVersion: string | null;
  updateUrl: string | null;
}
