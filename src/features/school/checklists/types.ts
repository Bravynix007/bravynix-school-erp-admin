/** One point of a checklist. */
export interface ChecklistItem {
  id: string;
  position: number;
  text: string;
  isDone: boolean;
}

/**
 * One of the person's own checklists (CHK-01, CHK-03): private, so no other person or role reads it. A card of the
 * list has no `items`; one read by its ID, and every change of one, has them.
 */
export interface ChecklistCard {
  id: string;
  title: string;
  /** The points ticked, all the points, and the share ticked, 0 to 100. */
  progress: { done: number; total: number; percent: number };
  /** 1 In Progress, 2 Completed: every point is ticked, and there is one. */
  status: number;
  updatedAt: string;
}

export interface Checklist extends ChecklistCard {
  items: ChecklistItem[];
}

export const isCompleted = (checklist: ChecklistCard): boolean => checklist.status === 2;
