import type { WordKey } from '@/words/words';

/** The kinds of exam (API design 10.4, EXM-02), by the codes the API sends, in the order they are offered. */
export const EXAM_TYPES: readonly { code: number; word: WordKey }[] = [
  { code: 1, word: 'examTypeUnitTest' },
  { code: 2, word: 'examTypeMidTerm' },
  { code: 3, word: 'examTypeFinal' },
  { code: 4, word: 'examTypeQuarterly' },
  { code: 5, word: 'examTypeHalfYearly' },
  { code: 6, word: 'examTypeAnnual' },
];
