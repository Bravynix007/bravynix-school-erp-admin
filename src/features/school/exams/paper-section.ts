import { sectionName } from '../section-options';
import type { ExamPaper } from './types';

/** "Class 5 · A"; a paper always names its section to the staff who arrange it. */
export const paperSectionName = (paper: ExamPaper) =>
  sectionName(paper.className ?? '', paper.sectionName ?? '');
