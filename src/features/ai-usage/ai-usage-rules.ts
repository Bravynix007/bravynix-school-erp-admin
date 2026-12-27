import type { StatusTone } from '@/components/ui/status-chip';
import { NEAR_CAP_PERCENT } from './ai-usage-copy';
import type { AiUsageRow } from './types';

export interface AiState {
  label: string;
  tone: StatusTone;
}

/** What an Institution's AI is doing now: off, stopped at its cap, close to it, or running. The word comes first (DESIGN.md 3). */
export function aiState(row: AiUsageRow): AiState {
  if (!row.aiEnabled) return { label: 'Off', tone: 'neutral' };
  if (row.capUsedPercent >= 100) return { label: 'Cap reached', tone: 'error' };
  if (row.capUsedPercent >= NEAR_CAP_PERCENT) return { label: 'Near the cap', tone: 'warning' };
  return { label: 'On', tone: 'success' };
}

/** The last 12 months, this month first, as `YYYY-MM` for the month filter. `today` is the India day `YYYY-MM-DD`. */
export function monthOptions(today: string): { value: string; label: string }[] {
  const [year = 0, month = 1] = today.split('-').map(Number);
  const names = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ];
  return Array.from({ length: 12 }, (_, back) => {
    const index = year * 12 + (month - 1) - back;
    const y = Math.floor(index / 12);
    const m = index % 12;
    return { value: `${y}-${String(m + 1).padStart(2, '0')}`, label: `${names[m]} ${y}` };
  });
}

/** "₹1.2345" as the API sends it, shown with two decimals; a figure under half a paisa still shows as it is. */
export function formatCost(value: string): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return value;
  return `₹${amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: amount < 1 ? 4 : 2 })}`;
}

/** Tokens in short: 12,400 → "12.4K", 3,200,000 → "3.2M", 4,800,000,000 → "4.8B". */
export function formatTokens(count: number): string {
  if (count >= 1_000_000_000) return `${(count / 1_000_000_000).toFixed(1)}B`;
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1)}K`;
  return String(count);
}

/** The GST on the model's price. The API's figures are all before it. */
export const GST_PERCENT = 18;

/** An amount as a bill shows it, each line to the paisa, so that the two add up to the total. */
export interface Bill {
  beforeGst: string;
  gst: string;
  total: string;
}

/** The bill for an amount before GST. */
export function billOf(beforeGstInr: number): Bill {
  const before = Math.round(beforeGstInr * 100);
  const gst = Math.round((before * GST_PERCENT) / 100);
  const rupees = (paise: number) => (paise / 100).toFixed(2);
  return { beforeGst: rupees(before), gst: rupees(gst), total: rupees(before + gst) };
}

/** The bill for this many questions at this price each. */
export function billForQuestions(questions: number, costPerQuestionInr: string): Bill {
  return billOf(questions * Number(costPerQuestionInr));
}

/** Where a price per question comes from, to finish "… a question, …". */
export function costBasis(fromOwnUse: boolean): string {
  return fromOwnUse ? 'the average of the last 90 days' : 'the price of a typical question';
}
