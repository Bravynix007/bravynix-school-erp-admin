import { describe, expect, it } from 'vitest';
import type { Translate } from '@/words/words';
import { boardName } from './board';

const words = ((word: string) => word) as unknown as Translate;

describe('boardName', () => {
  it.each([
    [1, 'boardCbse'],
    [2, 'boardIcse'],
    [3, 'boardState'],
    [4, 'boardIb'],
    [5, 'boardIgcse'],
    [6, 'boardOther'],
  ])('names board %i as the app does', (code, key) => {
    expect(boardName(words, code)).toBe(key);
  });

  it.each([null, 0, 7])('names none for %s', (code) => {
    expect(boardName(words, code)).toBeNull();
  });
});
