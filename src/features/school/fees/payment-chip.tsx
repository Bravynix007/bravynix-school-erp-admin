'use client';

import { StatusChip, type StatusTone } from '@/components/ui/status-chip';
import { useWords, type WordKey } from '@/words/words';
import { PAYMENT_STATUS, type PaymentStatus } from './types';

const LOOKS: Record<PaymentStatus, { word: WordKey; tone: StatusTone }> = {
  [PAYMENT_STATUS.notPaid]: { word: 'feesStatusNotPaid', tone: 'error' },
  [PAYMENT_STATUS.partiallyPaid]: { word: 'feesStatusPartiallyPaid', tone: 'warning' },
  [PAYMENT_STATUS.fullyPaid]: { word: 'feesStatusFullyPaid', tone: 'success' },
};

/** How much of a student's fees is paid, in a word and a colour. */
export function PaymentChip({ status }: { status: PaymentStatus }) {
  const t = useWords();
  const { word, tone } = LOOKS[status];
  return <StatusChip tone={tone} label={t(word as 'errorGeneric')} />;
}
