import { describe, expect, it } from 'vitest';
import { actionText, addDays, fieldChanges, isActionCode, rangeDays, roleName } from './audit-text';

describe('audit text', () => {
  it('accepts only a whole action such as owner.add', () => {
    expect(isActionCode('owner.add')).toBe(true);
    expect(isActionCode('access_block.lift')).toBe(true);
    expect(isActionCode('owner')).toBe(false);
    expect(isActionCode('Owner.add')).toBe(false);
    expect(isActionCode('owner.')).toBe(false);
    expect(isActionCode('x.')).toBe(false);
  });

  it('says an action in words', () => {
    expect(actionText('owner.add')).toBe('Owner add');
    expect(actionText('access_block.lift')).toBe('Access block lift');
  });

  it('names the five roles, and nothing for a job', () => {
    expect(roleName(1)).toBe('Super Admin');
    expect(roleName(5)).toBe('Parent');
    expect(roleName(null)).toBeNull();
  });

  it('moves a day by whole days across a month and a year', () => {
    expect(addDays('2026-12-13', -6)).toBe('2026-12-07');
    expect(addDays('2027-01-02', -29)).toBe('2026-12-04');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('turns a range into days that end today', () => {
    const custom = { from: '2026-11-01', to: '2026-11-30' };
    expect(rangeDays('today', '2026-12-13', custom)).toEqual({ from: '2026-12-13', to: '2026-12-13' });
    expect(rangeDays('7d', '2026-12-13', custom)).toEqual({ from: '2026-12-07', to: '2026-12-13' });
    expect(rangeDays('30d', '2026-12-13', custom)).toEqual({ from: '2026-11-14', to: '2026-12-13' });
    expect(rangeDays('custom', '2026-12-13', custom)).toEqual(custom);
    expect(rangeDays('custom', '2026-12-13', { from: '2026-11-01', to: '' })).toEqual({ from: '2026-11-01' });
    expect(rangeDays('', '2026-12-13', custom)).toEqual({});
  });

  it('lists each changed field with both sides, and leaves a side empty on a create or a delete', () => {
    expect(fieldChanges({ name: 'A', seats: 2 }, { name: 'B', seats: 2 })).toEqual([
      { field: 'name', before: 'A', after: 'B' },
      { field: 'seats', before: '2', after: '2' },
    ]);
    expect(fieldChanges(null, { name: 'B' })).toEqual([{ field: 'name', before: null, after: 'B' }]);
    expect(fieldChanges({ name: 'A' }, null)).toEqual([{ field: 'name', before: 'A', after: null }]);
    expect(fieldChanges(null, null)).toEqual([]);
    expect(fieldChanges(undefined, undefined)).toEqual([]);
  });

  it('shows a value that is not an object as one unnamed value', () => {
    expect(fieldChanges('old', 'new')).toEqual([{ field: 'Value', before: 'old', after: 'new' }]);
  });
});
