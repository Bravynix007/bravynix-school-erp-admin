import { ROLE } from '@/lib/auth/me';
import type { WordKey } from '@/words/words';

const TAB = { onlyForYou: 1, all: 2, allTeachers: 3, allStudents: 4 } as const;

export const TAB_TITLES = {
  [TAB.onlyForYou]: 'inboxTabOnlyForYou',
  [TAB.all]: 'inboxTabAll',
  [TAB.allTeachers]: 'inboxTabAllTeachers',
  [TAB.allStudents]: 'inboxTabAllStudents',
} as const satisfies Record<number, WordKey>;

export type InboxTab = keyof typeof TAB_TITLES;

/** The tabs a role sees (PRD 7.17): a teacher has no students' tab, a parent no teachers' tab. */
export function inboxTabs(roleCode: number): InboxTab[] {
  if (roleCode === ROLE.teacherStaff) return [TAB.onlyForYou, TAB.all, TAB.allTeachers];
  if (roleCode === ROLE.studentParent) return [TAB.onlyForYou, TAB.all, TAB.allStudents];
  return [TAB.onlyForYou, TAB.all, TAB.allTeachers, TAB.allStudents];
}

/** The categories a person can switch off (DDD 9.8), in the order of the settings page (PRD 10). */
export const CATEGORIES = {
  1: { title: 'notificationCategoryAttendance', detail: 'notificationCategoryAttendanceDetail' },
  2: { title: 'notificationCategoryDiary', detail: 'notificationCategoryDiaryDetail' },
  3: { title: 'notificationCategoryEvent', detail: 'notificationCategoryEventDetail' },
  4: { title: 'notificationCategoryExam', detail: 'notificationCategoryExamDetail' },
  5: { title: 'notificationCategoryFees', detail: 'notificationCategoryFeesDetail' },
  6: { title: 'notificationCategoryAdmission', detail: 'notificationCategoryAdmissionDetail' },
  7: { title: 'notificationCategoryMarksSheet', detail: 'notificationCategoryMarksSheetDetail' },
  8: { title: 'notificationCategoryAnnouncement', detail: 'notificationCategoryAnnouncementDetail' },
  9: { title: 'notificationCategoryAiReport', detail: 'notificationCategoryAiReportDetail' },
  10: { title: 'notificationCategoryPlatformDue', detail: 'notificationCategoryPlatformDueDetail' },
} as const satisfies Record<number, { title: WordKey; detail: WordKey }>;

export type Category = keyof typeof CATEGORIES;

const RECEIVED: Record<number, Category[]> = {
  [ROLE.societyOwner]: [3, 5, 7, 8, 9, 10],
  [ROLE.institutionAdmin]: [3, 5, 6, 7, 8, 9],
  [ROLE.teacherStaff]: [3, 4, 6, 8],
  [ROLE.studentParent]: [1, 2, 3, 4, 5, 8],
};

/** The categories a role receives (PRD 10): a setting for any other would change nothing. */
export function categoriesOf(roleCode: number): Category[] {
  return RECEIVED[roleCode] ?? [];
}
