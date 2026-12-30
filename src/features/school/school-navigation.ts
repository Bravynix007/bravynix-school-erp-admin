import {
  IconBell,
  IconBook,
  IconCalendarCheck,
  IconCalendarEvent,
  IconCalendarStar,
  IconCalendarWeek,
  IconChalkboard,
  IconChartBar,
  IconReceipt,
  IconRosetteDiscountCheck,
  IconClock,
  IconCurrencyRupee,
  IconFileCertificate,
  IconHome,
  IconListCheck,
  IconNote,
  IconNotebook,
  IconSchool,
  IconUserCircle,
  IconUsers,
  IconUsersGroup,
} from '@tabler/icons-react';
import type { NavGroup } from '@/config/navigation';
import { ROLE } from '@/lib/auth/me';
import type { Translate } from '@/words/words';

/** The school sidebar of one role. A page is listed once its area is complete (PRD 6.5). */
export function schoolNavigation(t: Translate, roleCode: number | undefined): NavGroup[] {
  const everyone: NavGroup['items'] = [
    { label: t('homeTitle'), href: '/school/home', icon: IconHome },
    { label: t('inboxTitle'), href: '/school/notifications', icon: IconBell },
    { label: t('profileTitle'), href: '/school/profile', icon: IconUserCircle },
  ];
  // The daily work of a school, which its staff do.
  const daily = [
    { label: t('attendanceTitle'), href: '/school/attendance', icon: IconCalendarCheck },
    { label: t('diaryTitle'), href: '/school/diary', icon: IconNotebook },
    { label: t('eventsTitle'), href: '/school/events', icon: IconCalendarStar },
  ] as const;
  // The person's own, in every role (PRD 7.10).
  const own = [
    { label: t('notesTitle'), href: '/school/notes', icon: IconNote },
    { label: t('checklistsTitle'), href: '/school/checklists', icon: IconListCheck },
  ] as const;
  if (roleCode === ROLE.teacherStaff) {
    everyone.splice(
      1,
      0,
      { label: t('classroomTitle'), href: '/school/my-students', icon: IconUsers },
      // A teacher's own week. An Owner or an Admin opens a section's, under its class.
      { label: t('timetableTitle'), href: '/school/timetable', icon: IconCalendarWeek },
      // The papers a teacher marks and invigilates.
      { label: t('examsTitle'), href: '/school/exam-schedule', icon: IconFileCertificate },
      ...daily,
      ...own,
    );
  } else if (roleCode === ROLE.societyOwner || roleCode === ROLE.institutionAdmin) {
    everyone.splice(
      1,
      0,
      ...daily,
      // An Owner or an Admin checks and locks the marks teachers have submitted.
      { label: t('marksVerifyTitle'), href: '/school/marks-verify', icon: IconRosetteDiscountCheck },
      ...own,
    );
  } else {
    everyone.splice(1, 0, ...own);
  }
  const groups: NavGroup[] = [{ items: everyone }];
  if (roleCode === ROLE.societyOwner || roleCode === ROLE.institutionAdmin) {
    groups.push({
      title: t('schoolSetupTitle'),
      items: [
        { label: t('institutionsTitle'), href: '/school/institutions', icon: IconSchool },
        { label: t('academicYearsTitle'), href: '/school/academic-years', icon: IconCalendarEvent },
        { label: t('timeSlotsTitle'), href: '/school/period-timings', icon: IconClock },
        { label: t('subjectsTitle'), href: '/school/subjects', icon: IconBook },
        { label: t('gradeBandsTitle'), href: '/school/grade-bands', icon: IconChartBar },
        { label: t('feesTitle'), href: '/school/fees', icon: IconCurrencyRupee },
        { label: t('feeReceiptTitle'), href: '/school/fee-receipt', icon: IconReceipt },
        { label: t('examsTitle'), href: '/school/exams', icon: IconFileCertificate },
        { label: t('classesTitle'), href: '/school/classes', icon: IconChalkboard },
        { label: t('staffTitle'), href: '/school/staff', icon: IconUsersGroup },
        { label: t('studentsTitle'), href: '/school/students', icon: IconUsers },
      ],
    });
  }
  return groups;
}
