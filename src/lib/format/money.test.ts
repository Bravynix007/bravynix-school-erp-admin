import { describe, expect, it } from 'vitest';
import { formatMoney, formatMoneyCompact, fromPaise, toPaise } from './money';

describe('formatMoney', () => {
  it.each([
    ['124500.00', '₹1,24,500.00'],
    ['0.00', '₹0.00'],
    ['999', '₹999.00'],
    ['1000.5', '₹1,000.50'],
    ['12345678.90', '₹1,23,45,678.90'],
    ['-94725.00', '-₹94,725.00'],
    ['007.10', '₹7.10'],
  ])('%s → %s', (input, expected) => {
    expect(formatMoney(input)).toBe(expected);
  });

  it('keeps digits a float would lose', () => {
    expect(formatMoney('90071992547409.99')).toBe('₹9,00,71,99,25,47,409.99');
  });

  it('returns anything that is not a decimal string unchanged', () => {
    expect(formatMoney('n/a')).toBe('n/a');
  });
});

describe('formatMoneyCompact', () => {
  it.each([
    ['680000.00', '₹6.8 L'],
    ['310000.00', '₹3.1 L'],
    ['100000.00', '₹1 L'],
    ['12000000.00', '₹1.2 Cr'],
    ['94725.00', '₹94,725'],
    // Rounding to one decimal must not write 100 lakh: that is a crore.
    ['9994999.00', '₹99.9 L'],
    ['9995000.00', '₹1 Cr'],
    ['9999999.99', '₹1 Cr'],
    ['99999.99', '₹99,999'],
  ])('%s → %s', (input, expected) => {
    expect(formatMoneyCompact(input)).toBe(expected);
  });
});

describe('toPaise and fromPaise', () => {
  it.each([
    ['50', 5000n],
    ['50.5', 5050n],
    ['50.05', 5005n],
    ['0.00', 0n],
    ['-2500.00', -250000n],
    ['-0.50', -50n],
    ['999999999999.99', 99999999999999n],
  ])('%s is %s paise', (text, paise) => {
    expect(toPaise(text)).toBe(paise);
  });

  it('refuses what is not an amount', () => {
    for (const text of ['', '-', '.', 'abc', '1.234', '1,000']) expect(toPaise(text)).toBeUndefined();
  });

  it('writes paise back with two decimals and a sign', () => {
    expect(fromPaise(5005n)).toBe('50.05');
    expect(fromPaise(-50n)).toBe('-0.50');
    expect(fromPaise(0n)).toBe('0.00');
  });
});
