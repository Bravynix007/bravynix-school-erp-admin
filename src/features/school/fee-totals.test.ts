import { describe, expect, it } from 'vitest';
import { shownPercent } from './fee-totals';

describe('the share of fees collected', () => {
  it('is never 0 once something is in, never 100 while something is owed', () => {
    expect(shownPercent('1.00', '999.00', 0.1)).toBe(1);
    expect(shownPercent('999.00', '1.00', 99.9)).toBe(99);
    expect(shownPercent('0.00', '999.00', 0)).toBe(0);
    expect(shownPercent('1000.00', '0.00', 100)).toBe(100);
    expect(shownPercent('1.00', '999.00', null)).toBeNull();
  });
});
