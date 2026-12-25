'use client';

import { useState } from 'react';
import { TextField } from '@/components/ui/text-field';
import { formatCount } from '@/lib/format/count';
import { costBasis, costOfQuestions, formatCost } from './ai-usage-rules';
import { typedNumber } from './cap-form';
import type { AiPlatformInfo } from './types';

/** Nine digits: far more questions than any month, and still a figure that fits the card. */
const MAX_DIGITS = 9;

/** The line beside the field. A number too long to price is said to be so: a shorter one is never priced instead. */
function answer(typed: string, costPerQuestionInr: string): string {
  const [whole = ''] = typed.split('.');
  if (whole === '') return 'Type a number to see what it would cost.';
  if (whole.length > MAX_DIGITS) return `That number is too long. Use at most ${MAX_DIGITS} digits.`;
  return `${formatCount(Number(whole))} questions cost about ${costOfQuestions(Number(whole), costPerQuestionInr)}`;
}

/** What a question costs, and what any number of them would (PRD 9.6): estimates, worked out as the number is typed. */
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
          About {formatCost(platform.costPerQuestionInr)} a question, {costBasis(platform.costFromOwnUse)}. An
          estimate before 18% GST, not a bill.
        </p>
      </div>
      <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
        <TextField
          label="Number of questions"
          inputMode="numeric"
          className="w-48"
          value={questions}
          onChange={(event) => setQuestions(typedNumber(event.target.value))}
        />
        <output aria-live="polite" className="flex min-h-10 items-center text-body">
          {answer(questions, platform.costPerQuestionInr)}
        </output>
      </div>
    </section>
  );
}
