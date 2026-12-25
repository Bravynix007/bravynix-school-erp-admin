import { describe, expect, it } from 'vitest';
import {
  addDays,
  formatInstant,
  formatInstantSeconds,
  formatSchoolDate,
  formatStamp,
  todayIst,
} from './date';

describe('dates', () => {
  it('formats a school day without a time zone shift', () => {
    expect(formatSchoolDate('2026-10-23')).toBe('23-10-2026');
  });

  it('shows instants in IST, 24 h', () => {
    expect(formatInstant('2026-10-23T04:45:00.000Z')).toBe('23-10-2026 10:15');
    // 18:30 UTC is already the next day in India.
    expect(formatInstant('2026-10-23T18:30:00.000Z')).toBe('24-10-2026 00:00');
  });

  it('stamps a person or System', () => {
    const at = '2026-10-23T04:45:00.000Z';
    expect(formatStamp({ id: 'p1', displayName: 'R. Nair', roleName: 'Super Admin' }, at)).toBe(
      'R. Nair · 23-10-2026 10:15',
    );
    expect(formatStamp({ id: null, displayName: 'System', roleName: null }, at)).toBe(
      'System · 23-10-2026 10:15',
    );
  });
});

describe('todayIst', () => {
  it('is the day in India, which starts at 18:30 UTC the evening before', () => {
    expect(todayIst(new Date('2026-10-23T18:29:00.000Z'))).toBe('2026-10-23');
    expect(todayIst(new Date('2026-10-23T18:30:00.000Z'))).toBe('2026-10-24');
    expect(todayIst(new Date('2026-12-31T20:00:00.000Z'))).toBe('2027-01-01');
  });
});

describe('formatInstantSeconds', () => {
  it('adds the seconds, in India time', () => {
    expect(formatInstantSeconds('2026-10-23T04:45:07.000Z')).toBe('23-10-2026 10:15:07');
    expect(formatInstantSeconds('not a time')).toBe('not a time');
  });
});

describe('addDays', () => {
  it('moves a day by whole days across a month and a year', () => {
    expect(addDays('2026-12-13', -6)).toBe('2026-12-07');
    expect(addDays('2027-01-02', -29)).toBe('2026-12-04');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
});
