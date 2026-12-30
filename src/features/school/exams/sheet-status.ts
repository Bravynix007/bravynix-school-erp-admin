import type { StatusTone } from '@/components/ui/status-chip';
import type { WordKey } from '@/words/words';
import { SHEET_STATUS } from './types';

/** How a marks sheet's status is shown, and what is said of a sheet in it. */
export const SHEET_STATUS_LOOK: Record<number, { word: WordKey; tone: StatusTone; note?: WordKey }> = {
  [SHEET_STATUS.draft]: { word: 'marksStatusDraft', tone: 'warning' },
  [SHEET_STATUS.submitted]: { word: 'marksStatusSubmitted', tone: 'info', note: 'marksSubmittedNote' },
  [SHEET_STATUS.locked]: { word: 'marksStatusLocked', tone: 'success', note: 'marksLockedNote' },
  [SHEET_STATUS.cancelled]: { word: 'marksStatusCancelled', tone: 'error', note: 'marksCancelledNote' },
};
