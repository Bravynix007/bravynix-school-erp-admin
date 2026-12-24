import type { AppPlatform, AppVersion, UpdateAppVersionBody } from './types';

/** Each platform as the console names it, and its app in a sentence. */
export const PLATFORMS: Record<AppPlatform, { name: string; app: string }> = {
  1: { name: 'Android', app: 'an Android app' },
  2: { name: 'iPhone', app: 'an iPhone app' },
};

export const URL_MAX = 500;

export interface UpdateForm {
  minimumVersion: string;
  updateUrl: string;
}

export function updateFormOf(row: AppVersion): UpdateForm {
  return { minimumVersion: row.minimumVersion ?? '', updateUrl: row.updateUrl ?? '' };
}

/** The request of a form: an empty field clears its setting. */
export function updateBody(row: AppVersion, form: UpdateForm): UpdateAppVersionBody {
  return {
    version: row.version,
    minimumVersion: form.minimumVersion.trim() || null,
    updateUrl: form.updateUrl.trim() || null,
  };
}

export function updateFormErrors(form: UpdateForm): Partial<Record<keyof UpdateForm, string>> {
  const version = form.minimumVersion.trim();
  const url = form.updateUrl.trim();
  const errors: Partial<Record<keyof UpdateForm, string>> = {};
  if (version !== '' && !/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(version)) {
    errors.minimumVersion = 'Write the version as 1.2.0.';
  }
  if (url === '') {
    if (version !== '') errors.updateUrl = 'Add the link the app is downloaded from.';
  } else if (!/^https:\/\/\S+$/.test(url)) {
    errors.updateUrl = 'Use a link that starts with https://.';
  }
  return errors;
}

export function isChanged(row: AppVersion, body: UpdateAppVersionBody): boolean {
  return body.minimumVersion !== row.minimumVersion || body.updateUrl !== row.updateUrl;
}

/** A new minimum version stops phones, so it is confirmed first; a new link or lifting it is not. */
export function stopsPhones(row: AppVersion, body: UpdateAppVersionBody): boolean {
  return body.minimumVersion !== null && body.minimumVersion !== row.minimumVersion;
}
