import { describe, expect, it } from 'vitest';
import { usageRow } from '@/test/ai-usage';
import { aiState, billForQuestions, billOf, formatCost, formatTokens, monthOptions } from './ai-usage-rules';
import { capErrors, capFormOf, isChanged, settingsBody } from './cap-form';

describe('aiState', () => {
  it('is Off first, whatever the use', () => {
    expect(aiState(usageRow({ aiEnabled: false, capUsedPercent: 100 }))).toEqual({
      label: 'Off',
      tone: 'neutral',
    });
  });

  it('marks the 80% and 100% lines', () => {
    expect(aiState(usageRow({ capUsedPercent: 79 })).label).toBe('On');
    expect(aiState(usageRow({ capUsedPercent: 80 }))).toEqual({ label: 'Near the cap', tone: 'warning' });
    expect(aiState(usageRow({ capUsedPercent: 99 })).label).toBe('Near the cap');
    expect(aiState(usageRow({ capUsedPercent: 100 }))).toEqual({ label: 'Cap reached', tone: 'error' });
    expect(aiState(usageRow({ capUsedPercent: 250 })).label).toBe('Cap reached');
  });
});

describe('monthOptions', () => {
  it('lists twelve months back from the India month, across a year end', () => {
    const options = monthOptions('2026-02-10');
    expect(options).toHaveLength(12);
    expect(options[0]).toEqual({ value: '2026-02', label: 'February 2026' });
    expect(options[1]).toEqual({ value: '2026-01', label: 'January 2026' });
    expect(options[2]).toEqual({ value: '2025-12', label: 'December 2025' });
    expect(options[11]).toEqual({ value: '2025-03', label: 'March 2025' });
  });
});

describe('formatting', () => {
  it('shows a cost in rupees and keeps the digits of a small one', () => {
    expect(formatCost('74.4000')).toBe('₹74.40');
    expect(formatCost('0.0123')).toBe('₹0.0123');
    expect(formatCost('12345.6')).toBe('₹12,345.60');
    expect(formatCost('x')).toBe('x');
  });

  it('bills an amount with 18% GST, to the paisa, so that the lines add up', () => {
    expect(billOf(232.8)).toEqual({ beforeGst: '232.80', gst: '41.90', total: '274.70' });
    expect(billOf(0)).toEqual({ beforeGst: '0.00', gst: '0.00', total: '0.00' });
    // Eight questions are 1.8624: the GST is of the 1.86 the bill shows. Taken from the fraction behind it, it
    // would be 0.34 and the total 2.20.
    expect(billForQuestions(8, '0.2328')).toEqual({ beforeGst: '1.86', gst: '0.33', total: '2.19' });
  });

  it('shortens tokens to thousands, millions and billions', () => {
    expect(formatTokens(950)).toBe('950');
    expect(formatTokens(12_400)).toBe('12.4K');
    expect(formatTokens(4_800_000)).toBe('4.8M');
    expect(formatTokens(4_800_000_000)).toBe('4.8B');
  });
});

describe('cap form', () => {
  it('starts from the row, with the platform default as a choice', () => {
    expect(capFormOf(usageRow())).toEqual({ enabled: true, useDefault: true, cap: '' });
    expect(capFormOf(usageRow({ monthlyQuestionCap: 0, aiEnabled: false }))).toEqual({
      enabled: false,
      useDefault: false,
      cap: '0',
    });
  });

  it('asks for a cap unless the default is used, and refuses more than a million', () => {
    expect(capErrors({ enabled: true, useDefault: true, cap: '' })).toEqual({});
    expect(capErrors({ enabled: true, useDefault: false, cap: '' }).monthlyQuestionCap).toMatch(/Enter/);
    expect(capErrors({ enabled: true, useDefault: false, cap: '0' })).toEqual({});
    expect(capErrors({ enabled: true, useDefault: false, cap: '1000000' })).toEqual({});
    expect(capErrors({ enabled: true, useDefault: false, cap: '1000001' }).monthlyQuestionCap).toMatch(
      /at most/,
    );
  });

  it('sends only what changed, with the version, and null for the default', () => {
    const row = usageRow({ monthlyQuestionCap: 500, version: 7 });
    expect(settingsBody(row, { enabled: false, useDefault: false, cap: '500' })).toEqual({
      version: 7,
      aiEnabled: false,
    });
    expect(settingsBody(row, { enabled: true, useDefault: true, cap: '' })).toEqual({
      version: 7,
      monthlyQuestionCap: null,
    });
    expect(settingsBody(row, { enabled: true, useDefault: false, cap: '0' })).toEqual({
      version: 7,
      monthlyQuestionCap: 0,
    });
  });

  it('knows when nothing changed, which the API would refuse as an empty change', () => {
    const row = usageRow({ monthlyQuestionCap: 500 });
    expect(isChanged(row, { enabled: true, useDefault: false, cap: '500' })).toBe(false);
    expect(isChanged(row, { enabled: true, useDefault: false, cap: '501' })).toBe(true);
  });
});
