import type { StatusTone } from '@/components/ui/status-chip';
import type { WordKey } from '@/words/words';
import { SHEET_STATUS } from './types';

interface SheetLook {
  word: WordKey;
  tone: StatusTone;
  note?: WordKey;
}

/** How a marks sheet's status is shown, and what is said of a sheet in it. */
export const SHEET_STATUS_LOOK: Record<number, SheetLook> = {
  [SHEET_STATUS.draft]: { word: 'marksStatusDraft', tone: 'warning' },
  [SHEET_STATUS.submitted]: { word: 'marksStatusSubmitted', tone: 'info', note: 'marksSubmittedNote' },
  [SHEET_STATUS.locked]: { word: 'marksStatusLocked', tone: 'success', note: 'marksLockedNote' },
  [SHEET_STATUS.cancelled]: { word: 'marksStatusCancelled', tone: 'error', note: 'marksCancelledNote' },
};

const NOT_STARTED: SheetLook = { word: 'marksStatusNotStarted', tone: 'neutral' };

/** How a paper's marks are shown: by the status of its sheet, or as not started with none. */
export const sheetLook = (status: number | null | undefined): SheetLook =>
  (status === null || status === undefined ? undefined : SHEET_STATUS_LOOK[status]) ?? NOT_STARTED;
