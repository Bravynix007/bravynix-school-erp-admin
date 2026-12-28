/** HOME-01 as the server sends it (API design 10.27), with the other reads the Home page makes. */

/** Whose Home to read: an Institution for an Owner, an Admin or a teacher, a child for a parent. */
export type HomeScope = { institutionId: string } | { studentId: string };

export interface HomeBanner {
  id: string;
  title: string;
  image: { url: string };
  linkUrl: string | null;
}

export interface HomeEvent {
  id: string;
  title: string;
  venue: string | null;
  /** `YYYY-MM-DD`, as every school day. */
  startDate: string;
  durationLabel: string;
  isHoliday: boolean;
}

export interface HomeEnquiry {
  id: string;
  studentName: string;
  className: string;
  /** 1 New to 7 Closed (API design 10.29). */
  enquiryStatus: number;
  followUpDate: string | null;
}

export interface HomeLesson {
  periodNo: number;
  label: string | null;
  /** `HH:mm`. */
  startTime: string;
  endTime: string;
  isBreak: boolean;
  subject: { name: string } | null;
  teacher: { displayName: string } | null;
  sectionName: string | null;
  className: string | null;
}

/** The card of the section a teacher leads. */
export interface ClassAttendance {
  section: { name: string; className: string };
  isHoliday: boolean;
  holidayTitle: string | null;
  rosterCount: number;
  presentCount: number;
  isSubmitted: boolean;
}

/** A day of ATT-07. A status this version does not know is shown as not marked. */
export type DayStatus =
  'present' | 'absent' | 'late' | 'half_day' | 'leave' | 'holiday' | 'not_marked' | 'not_enrolled';

/** The card of a parent's child. */
export interface ChildAttendance {
  todayStatus: DayStatus;
  holidayTitle: string | null;
  monthPercentage: number | null;
  /** The last days with a mark or a holiday, oldest first. */
  recentDays: { date: string; status: DayStatus }[];
}

export interface WeekAttendance {
  days: { date: string; percentage: number | null }[];
  weekPercentage: number | null;
  previousWeekPercentage: number | null;
}

/** Money stays an exact decimal string (API design 7.3). */
export interface FeesSnapshot {
  total: string;
  collected: string;
  pending: string;
  collectedPercent: number | null;
}

export interface HomeDiaryEntry {
  id: string;
  diaryDate: string;
  subject: { name: string };
  description: string;
  teacher: { displayName: string } | null;
  sectionName: string | null;
  className: string | null;
}

export interface HomeResult {
  publicationId: string;
  exam: { name: string };
  section: { name: string | null; className: string | null };
  totalStudents: number;
  passedStudents: number;
  classAveragePercentage: string | null;
}

export interface HomeMarks {
  exam: { id: string; name: string };
  totalObtained: number;
  totalMax: number;
  percentage: number;
  gradeName: string | null;
  isPassed: boolean;
}

/**
 * Every card but the unread count, which the bell reads for itself. A card the role does not have, one with nothing
 * to say and one that could not be computed are all absent or null; `meta.failedCards` names the last kind.
 */
export interface HomeCards {
  greeting: { firstName: string | null; date: string; logoUrl: string | null } | null;
  banners: HomeBanner[] | null;
  upcomingEvents: HomeEvent[] | null;
  tiles?: { totalStudents: number; teachersAndStaff: number; pendingAdmissions: number } | null;
  actionRequired?: HomeEnquiry[] | null;
  recentAdmissions?: HomeEnquiry[] | null;
  studentTrend?: { date: string; students: number }[] | null;
  weekAttendance?: WeekAttendance | null;
  admissionsSplit?: { newEnquiries: number; visited: number; followUpsDue: number } | null;
  feesSnapshot?: FeesSnapshot | null;
  todayTimetable?: HomeLesson[] | null;
  /** A teacher's names its section; a parent's has the child's day. */
  attendanceCard?: ClassAttendance | ChildAttendance | null;
  diaryDue?: number | null;
  recentDiaryEntries?: HomeDiaryEntry[] | null;
  recentResults?: HomeResult[] | null;
  recentMarks?: HomeMarks[] | null;
  diaryNotes?: HomeDiaryEntry[] | null;
}

export interface Home {
  cards: HomeCards;
  /** Something is missing from the page. */
  isPartial: boolean;
}

/** One row of INS-01. */
export interface InstitutionOption {
  id: string;
  name: string;
  logoUrl: string | null;
}

/** One row of SOC-02, which only a Society Owner reads. */
export interface SocietyBlock {
  id: string;
  section: 'owners' | 'staff' | 'students';
  institutionName: string | null;
  reason: string;
  blockedAt: string;
}
