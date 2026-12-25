import { describe, expect, it } from 'vitest';
import { formatCount, formatFileSize } from './count';

describe('formatCount', () => {
  it('groups in the Indian way', () => {
    expect(formatCount(0)).toBe('0');
    expect(formatCount(1650)).toBe('1,650');
    expect(formatCount(124500)).toBe('1,24,500');
    expect(formatCount(12345678)).toBe('1,23,45,678');
  });
});

describe('formatFileSize', () => {
  it('uses the largest unit that keeps the number short', () => {
    expect(formatFileSize(0)).toBe('0 B');
    expect(formatFileSize(1023)).toBe('1023 B');
    expect(formatFileSize(1024)).toBe('1 KB');
    expect(formatFileSize(1_468_006)).toBe('1.4 MB');
    expect(formatFileSize(25 * 1024 * 1024)).toBe('25 MB');
    expect(formatFileSize(2.1 * 1024 ** 3)).toBe('2.1 GB');
    expect(formatFileSize(3 * 1024 ** 5)).toBe('3,072 TB');
  });
});
