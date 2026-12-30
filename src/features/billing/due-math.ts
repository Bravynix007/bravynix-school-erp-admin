import { fromPaise, toPaise } from '@/lib/format/money';

export interface DueSum {
  base: string;
  total: string;
  /** The total would be below zero, which the API refuses (`TOTAL_NEGATIVE`). */
  negative: boolean;
}

/** Students times the rate, plus the signed adjustment; `undefined` while an amount is not a number yet. */
export function sumDue(studentCount: number, rate: string, adjustment: string): DueSum | undefined {
  const perStudent = toPaise(rate);
  const adjust = toPaise(adjustment === '' || adjustment === '-' ? '0' : adjustment);
  if (perStudent === undefined || adjust === undefined || !Number.isInteger(studentCount)) return undefined;
  const base = BigInt(studentCount) * perStudent;
  const total = base + adjust;
  return { base: fromPaise(base), total: fromPaise(total), negative: total < 0n };
}
