'use client';

import { useState } from 'react';
import { MoneyBreakdown } from '@/components/ui/money-breakdown';
import { TextField } from '@/components/ui/text-field';
import { formatCount } from '@/lib/format/count';
import { billForQuestions, costBasis, formatCost, GST_PERCENT } from './ai-usage-rules';
import { typedNumber } from './cap-form';
import type { AiPlatformInfo } from './types';

/** Nine digits: far more questions than any month, and still a figure that fits the card. */
const MAX_DIGITS = 9;

/**
 * The bill for the number typed: before GST, the GST and the total. A number too long to price is said to be so: a
 * shorter one is never priced instead.
 */
function QuestionsBill({ typed, costPerQuestionInr }: { typed: string; costPerQuestionInr: string }) {
  const [whole = ''] = typed.split('.');
  if (whole === '') return <p className="pt-7 text-body">Type a number to see what it would cost.</p>;
  if (whole.length > MAX_DIGITS) {
    return <p className="pt-7 text-body">That number is too long. Use at most {MAX_DIGITS} digits.</p>;
  }
  const questions = Number(whole);
  const bill = billForQuestions(questions, costPerQuestionInr);
  return (
    <MoneyBreakdown
      label="Estimated bill"
      rows={[
        {
          label: 'Amount before GST',
          note: `${formatCount(questions)} questions × ${formatCost(costPerQuestionInr)}`,
          amount: bill.beforeGst,
        },
        { label: `GST at ${GST_PERCENT}%`, amount: bill.gst },
      ]}
      total={{ label: 'Total including GST', amount: bill.total }}
    />
  );
}

/** What a question costs, and the bill for any number of them (PRD 9.6): estimates, worked out as the number is typed. */
export function AiCostCard({ platform }: { platform: AiPlatformInfo }) {
  const [questions, setQuestions] = useState('');
  return (
    <section
      aria-labelledby="ai-cost-heading"
      className="mb-4 flex flex-col gap-3 rounded-lg border border-line bg-surface p-4"
    >
      <div>
        <h2 id="ai-cost-heading" className="text-h3 font-semibold">
          What questions cost
        </h2>
        <p className="text-caption text-ink-secondary">
          About {formatCost(platform.costPerQuestionInr)} a question before GST,{' '}
          {costBasis(platform.costFromOwnUse)}. These are estimates, not a bill from Google.
        </p>
      </div>
      <div className="flex flex-wrap items-start gap-x-8 gap-y-2">
        <TextField
          label="Number of questions"
          inputMode="numeric"
          className="w-48"
          value={questions}
          onChange={(event) => setQuestions(typedNumber(event.target.value))}
        />
        <div role="status" aria-live="polite" className="w-full max-w-sm">
          <QuestionsBill typed={questions} costPerQuestionInr={platform.costPerQuestionInr} />
        </div>
      </div>
    </section>
  );
}
