import { describe, expect, it } from 'vitest';
import type { AppVersion } from './types';
import { isChanged, stopsPhones, updateBody, updateFormErrors, updateFormOf } from './update-form';

const APK = 'https://downloads.example/bravynix-erp.apk';
const row: AppVersion = {
  platform: 1,
  minimumVersion: '1.2.0',
  updateUrl: APK,
  version: 4,
  createdBy: { id: null, displayName: 'System', roleName: null },
  createdAt: '2026-12-24T08:00:00.000Z',
  updatedBy: { id: 'p1', displayName: 'A. Rao', roleName: 'Super Admin' },
  updatedAt: '2026-12-24T09:00:00.000Z',
};

describe('the forced update form', () => {
  it('starts from the row, and sends an empty field as null with the version read', () => {
    expect(updateFormOf(row)).toEqual({ minimumVersion: '1.2.0', updateUrl: APK });
    expect(updateBody(row, { minimumVersion: ' ', updateUrl: ` ${APK} ` })).toEqual({
      version: 4,
      minimumVersion: null,
      updateUrl: APK,
    });
  });

  it.each(['1.2', '1.2.0+4', 'v1.2.0', 'latest'])('refuses the version %s', (minimumVersion) => {
    expect(updateFormErrors({ minimumVersion, updateUrl: APK }).minimumVersion).toBe(
      'Write the version as 1.2.0.',
    );
  });

  it('needs a link while an update is forced, and only an https one', () => {
    expect(updateFormErrors({ minimumVersion: '1.3.0', updateUrl: '' }).updateUrl).toBe(
      'Add the link the app is downloaded from.',
    );
    expect(updateFormErrors({ minimumVersion: '', updateUrl: 'http://x.example/a.apk' }).updateUrl).toBe(
      'Use a link that starts with https://.',
    );
    expect(updateFormErrors({ minimumVersion: '', updateUrl: '' })).toEqual({});
  });

  it('asks for a confirmation only when the minimum version moves to a new value', () => {
    const body = (minimumVersion: string | null, updateUrl = APK) => ({
      version: 4,
      minimumVersion,
      updateUrl,
    });
    expect(stopsPhones(row, body('1.3.0'))).toBe(true);
    expect(stopsPhones(row, body('1.2.0', `${APK}?v=2`))).toBe(false);
    expect(stopsPhones(row, body(null))).toBe(false);
    expect(isChanged(row, body('1.2.0'))).toBe(false);
    expect(isChanged(row, body(null))).toBe(true);
  });
});
