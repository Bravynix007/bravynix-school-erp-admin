import type { Translate, WordKey } from '@/words/words';

/** The boards an Institution can follow (PRD 11.4), by the API's code. */
const BOARDS: Record<number, WordKey> = {
  1: 'boardCbse',
  2: 'boardIcse',
  3: 'boardState',
  4: 'boardIb',
  5: 'boardIgcse',
  6: 'boardOther',
};

export const BOARD_CODES = Object.keys(BOARDS).map(Number);

/** Null where none is set, or for a code this version does not know. */
export function boardName(t: Translate, code: number | null): string | null {
  const key = code === null ? undefined : BOARDS[code];
  return key ? t(key as 'boardCbse') : null;
}
