import { describe, expect, it } from 'vitest';
import { emptyExportForm, exportBody, exportFormErrors } from './export-form';

describe('export form', () => {
  it('sends nothing for an ordinary export, whatever is typed in the hidden reason', () => {
    expect(exportFormErrors(emptyExportForm)).toEqual({});
    expect(exportBody({ legal: false, reason: 'left from before' })).toEqual({});
  });

  it('needs a trimmed reason of 10 to 500 characters for a legal request', () => {
    expect(exportFormErrors({ legal: true, reason: '   ' })).toEqual({
      reason: 'Give the reason for the legal request.',
    });
    expect(exportFormErrors({ legal: true, reason: ' too short ' })).toEqual({
      reason: 'Write at least 10 characters.',
    });
    expect(exportFormErrors({ legal: true, reason: 'x'.repeat(501) })).toEqual({
      reason: 'Keep it to 500 characters.',
    });
    expect(exportFormErrors({ legal: true, reason: 'Court order 41/2026' })).toEqual({});
  });

  it('sends a legal request with its trimmed reason', () => {
    expect(exportBody({ legal: true, reason: '  Court order 41/2026 ' })).toEqual({
      includesSensitive: true,
      reason: 'Court order 41/2026',
    });
  });
});
