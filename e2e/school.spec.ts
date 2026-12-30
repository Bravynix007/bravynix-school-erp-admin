import type { Locator, Page, Request, Route } from '@playwright/test';
import { axeViolations, envelope, expect, failure, mockApi, test, pressSendCode, PNG } from './fixtures';

/** The school pages: one sign-in for everyone, the role chooser, the frame and Profile (PRD 6.5). */

const admin = {
  roleCode: 3,
  societyId: 's1',
  societyName: 'Sri Vidya Educational Society',
  isBlocked: false,
};
const owner = { ...admin, roleCode: 2 };
const teacher = { ...admin, roleCode: 4, staffMemberId: 'm1', homeInstitutionId: 'i1' };
const parent = {
  roleCode: 5,
  societyId: null,
  societyName: null,
  isBlocked: false,
  children: [
    {
      studentId: 'c1',
      firstName: 'Diya',
      lastName: 'Reddy',
      institutionName: 'Sri Vidya Higher Primary and High School',
      className: '6',
      sectionName: 'A',
      isBlocked: false,
      feesOnly: false,
    },
  ],
};

const institution = {
  id: 'i1',
  version: 1,
  code: 'SVHPHS',
  name: 'Sri Vidya Higher Primary and High School',
  place: 'Whitefield',
  boardCode: 1,
  affiliationNumber: '830123456789012345',
  gstin: '29ABCDE1234F1Z5',
  email: 'office.higher.primary.and.high.school@school.test',
  phone: { countryCode: '91', number: '9000000000' },
  telephone: null,
  address: { line1: '12 Temple Road, Near the Government Lake', line2: null, pincode: '560066' },
  classesOffered: [{ id: 'cat1', name: 'Primary' }],
  logoFileId: null as string | null,
  logoUrl: null as string | null,
};
const YEARS = [
  {
    id: 'y27',
    institutionId: 'i1',
    name: '2027-2028 (provisional)',
    startDate: '2027-06-01',
    endDate: '2028-04-30',
    isCurrent: false,
    version: 1,
  },
  {
    id: 'y26',
    institutionId: 'i1',
    name: '2026-2027',
    startDate: '2026-06-01',
    endDate: '2027-04-30',
    isCurrent: true,
    version: 3,
  },
];
/** Exams of the current year: one with a name as long as it may be and nowhere to break it, its datesheet out. */
const EXAMS = [
  {
    id: 'x1',
    institutionId: 'i1',
    academicYearId: 'y26',
    name: 'Halfyearlyexamination'.repeat(5).slice(0, 100),
    examType: 5,
    startDate: '2026-10-05',
    endDate: '2026-10-14',
    datesheetPublishedAt: '2026-09-01T04:30:00.000Z',
    version: 2,
  },
  {
    id: 'x2',
    institutionId: 'i1',
    academicYearId: 'y26',
    name: 'Unit test 1',
    examType: 1,
    startDate: '2026-07-20',
    endDate: '2026-07-22',
    datesheetPublishedAt: null,
    version: 1,
  },
];
/** A paper with every text as long as it may be, and one that says the least. */
const PAPERS = [
  {
    id: 'pp1',
    examId: 'x2',
    sectionId: 's1',
    sectionName: 'Saraswathi'.repeat(3),
    className: 'Vivekananda'.repeat(6).slice(0, 60),
    subject: { id: 'm', name: 'Mathematics'.repeat(10).slice(0, 100) },
    examDate: '2026-07-20',
    startTime: '10:00',
    endTime: '12:30',
    roomName: 'Examinationhall'.repeat(4).slice(0, 50),
    maxMarks: 1000,
    passingMarks: 1000,
    subjectTeacher: { id: 'm1', displayName: 'Venkatanarasimha'.repeat(3) },
    invigilator: { id: 'm1', displayName: 'Venkatanarasimha'.repeat(3) },
    version: 1,
  },
  {
    id: 'pp2',
    examId: 'x2',
    sectionId: 's6',
    sectionName: 'A',
    className: 'Class 6',
    subject: { id: 'd', name: 'Drawing' },
    examDate: '2026-07-21',
    startTime: '10:00',
    endTime: '11:00',
    roomName: null,
    maxMarks: 50,
    passingMarks: 18,
    subjectTeacher: null,
    invigilator: null,
    version: 2,
  },
];
const PERIODS = [
  {
    id: 'p1',
    institutionId: 'i1',
    academicYearId: 'y26',
    periodNo: 1,
    label: null,
    startTime: '09:40',
    endTime: '10:20',
    isBreak: false,
    version: 2,
  },
  {
    id: 'p5',
    institutionId: 'i1',
    academicYearId: 'y26',
    periodNo: 5,
    label: 'Lunch and the afternoon assembly',
    startTime: '13:00',
    endTime: '13:40',
    isBreak: true,
    version: 1,
  },
];
const SUBJECTS = [
  { id: 'd', name: 'Drawing', code: null, version: 1 },
  // As long as a name and a code may be, with nowhere to break them.
  { id: 'm', name: 'Mathematics'.repeat(10).slice(0, 100), code: 'MATHS'.repeat(10), version: 2 },
];
const BANDS = [
  {
    id: 'a1',
    institutionId: 'i1',
    name: 'A1',
    minPercentage: 91,
    maxPercentage: 100,
    gradePoint: 10,
    description: 'Outstanding'.repeat(9).slice(0, 100),
    version: 2,
  },
  {
    id: 'a2',
    institutionId: 'i1',
    name: 'W'.repeat(20),
    minPercentage: 81.25,
    maxPercentage: 90.99,
    gradePoint: null,
    description: null,
    version: 1,
  },
];
const PRIMARY = { id: 'cat1', code: 'PRIMARY', name: 'Primary' };
const PRE_UNIVERSITY = {
  id: 'cat2',
  code: 'PRE_UNIVERSITY',
  name: 'Pre-University (Science, Commerce and Arts)',
};
const CLASSES = [
  {
    id: 'c6',
    institutionId: 'i1',
    predefinedClass: { id: 'p6', code: 'CLASS_6', name: 'Class 6' },
    category: PRIMARY,
    streamName: null,
    displayName: 'Class 6',
    code: 'VI',
    sectionCount: 2,
    version: 1,
  },
  {
    id: 'c11',
    institutionId: 'i1',
    predefinedClass: { id: 'p11', code: 'PU_1', name: 'PU 1' },
    category: PRE_UNIVERSITY,
    streamName: 'Physics, Chemistry'.padEnd(30, 'm'),
    // As long as a name and a code may be, with nowhere to break them.
    displayName: 'Vivekananda'.repeat(6).slice(0, 60),
    code: 'PUCSCIENCE'.repeat(5),
    sectionCount: 1,
    version: 1,
  },
];
const SECTIONS = [
  {
    id: 's1',
    classId: 'c11',
    predefinedSection: { id: 'pa', code: 'A', name: 'A' },
    // As long as a name may be, with nowhere to break it.
    displayName: 'Saraswathi'.repeat(3),
    capacity: 32767,
    currentStudentCount: 1234,
    version: 1,
  },
];
const RECEIPT = {
  version: 2,
  showLogo: true,
  showAddress: true,
  // As long as an address may be, with nowhere to break it.
  address: 'Venkateshwara'.repeat(23),
  showPhone: true,
  phone: null,
  profile: { address: null, phone: '+91 90000 00000', logoUrl: null, logoPrintable: false },
};
/** A one page PDF, enough for a viewer to draw. */
const PDF = [
  '%PDF-1.4',
  '1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj',
  '2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj',
  '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>>endobj',
  'trailer<</Root 1 0 R>>',
  '%%EOF',
].join('\n');
const greeting = { firstName: 'Priya', date: '2026-12-28', logoUrl: null };
const upcomingEvents = [
  {
    id: 'e1',
    title: 'Sankranti holiday',
    venue: null,
    startDate: '2027-01-14',
    durationLabel: 'All day',
    isHoliday: true,
  },
];
/** Two notes as long as their words may be, with nowhere to break them; one is pinned and has no title. */
const NOTES = [
  {
    id: 'n2',
    title: null,
    content: 'Chalkanddusters'.repeat(40),
    isPinned: true,
    createdAt: '2027-01-02T04:30:00.000Z',
    updatedAt: '2027-01-03T04:30:00.000Z',
  },
  {
    id: 'n1',
    title: 'Parentteachermeeting'.repeat(13).slice(0, 255),
    content: 'Bring the marks register.\nCall the bus driver.\n' + 'Registerofmarks'.repeat(30),
    isPinned: false,
    createdAt: '2027-01-01T04:30:00.000Z',
    updatedAt: '2027-01-02T04:30:00.000Z',
  },
];

/** A checklist whose name and points are as long as they may be, with nowhere to break them. */
const CHECKLIST = {
  id: 'k1',
  title: 'Annualdayarrangements'.repeat(8).slice(0, 150),
  progress: { done: 1, total: 2, percent: 50 },
  status: 1,
  createdAt: '2027-01-01T04:30:00.000Z',
  updatedAt: '2027-01-02T04:30:00.000Z',
  items: [
    { id: 'k1a', position: 0, text: 'Countchairsandtables'.repeat(25), isDone: true, doneAt: null },
    { id: 'k1b', position: 1, text: 'Call the bus driver', isDone: false, doneAt: null },
  ],
};

/** An event and a holiday of a month, as long as their words may be, with nowhere to break them. */
const EVENTS = [
  {
    id: 'e1',
    title: 'Annualsportsandculturalcelebration'.repeat(5).slice(0, 150),
    description: 'Songs, a play and the prize giving.\nParents and grandparents are welcome.',
    venue: 'Indoorstadium'.repeat(16).slice(0, 200),
    startDate: '2027-01-12',
    endDate: '2027-01-12',
    durationLabel: 'Fromeveningtillnight'.repeat(3).slice(0, 50),
    audience: 2,
    scope: 2,
    presetImageCode: 'sports',
    image: null,
    isHoliday: false,
    holidayType: null,
    holidayForStudents: false,
    holidayForStaff: false,
    holidayPredefinedClassIds: [],
    institutionId: 'i1',
    canEdit: true,
    version: 1,
  },
  {
    id: 'e2',
    title: 'Sankranti holiday',
    description: null,
    venue: null,
    startDate: '2027-01-14',
    endDate: '2027-01-16',
    durationLabel: '3 Days Holiday',
    audience: 1,
    scope: 1,
    presetImageCode: null,
    image: null,
    isHoliday: true,
    holidayType: 2,
    holidayForStudents: true,
    holidayForStaff: true,
    holidayPredefinedClassIds: ['pc1', 'pc2'],
    institutionId: null,
    canEdit: true,
    version: 1,
  },
];
const ADMIN_HOME = {
  greeting,
  banners: [],
  upcomingEvents,
  tiles: { totalStudents: 1240, teachersAndStaff: 68, pendingAdmissions: 9 },
  studentTrend: [
    { date: '2026-12-21', students: 1231 },
    { date: '2026-12-28', students: 1240 },
  ],
  admissionsSplit: { newEnquiries: 4, visited: 2, followUpsDue: 1 },
  weekAttendance: {
    days: Array.from({ length: 7 }, (_, day) => ({
      date: `2026-12-${22 + day}`,
      percentage: day === 5 ? null : 88 + day,
    })),
    weekPercentage: 91,
    previousWeekPercentage: 93,
  },
  feesSnapshot: {
    total: '12500000.00',
    collected: '9912500.00',
    pending: '2587500.00',
    collectedPercent: 79.3,
  },
  actionRequired: [
    {
      id: 'q1',
      studentName: 'Kiran Venkataraman Subramanian',
      className: 'Class 5',
      enquiryStatus: 2,
      followUpDate: '2026-12-27',
    },
  ],
  recentAdmissions: [],
};
const CHILD_HOME = {
  greeting,
  banners: [],
  upcomingEvents,
  todayTimetable: [],
  attendanceCard: {
    todayStatus: 'present',
    holidayTitle: null,
    monthPercentage: 96,
    recentDays: Array.from({ length: 14 }, (_, day) => ({
      date: `2026-12-${10 + day}`,
      status: day === 3 ? 'absent' : day === 6 ? 'holiday' : 'present',
    })),
  },
  recentMarks: [],
  diaryNotes: [],
};

const NOTICES = [
  {
    id: 'n1',
    createdAt: '2026-12-28T04:45:00.000Z',
    category: 8,
    title: 'Parent-teacher meeting on Saturday',
    body: 'Please come to the main hall by 10 in the morning.\nBring the progress card.',
    senderDisplayName: 'Venkataraman Subramanian',
    isRead: false,
  },
];

/** A school user with two roles. ME-01 answers with the role chosen and the language saved so far. */
const STUDENT = {
  id: 'st1',
  institutionId: 'i1',
  // As long as an ID, a name and a roll number may be, with nowhere to break them.
  admissionNo: 'SVHPHS'.repeat(6).slice(0, 30),
  firstName: 'Venkatanarasimha'.repeat(4).slice(0, 50),
  lastName: 'Lakshmipathi'.repeat(5).slice(0, 50),
  photoFileId: 'f9',
  placement: {
    academicYearId: 'y1',
    classId: 'c6',
    sectionId: 's6',
    rollNumber: 'R'.repeat(20),
    startDate: '2026-06-01',
  },
  isBlocked: true,
};
const PROFILE = {
  ...STUDENT,
  gender: 1,
  dateOfBirth: '2015-04-09',
  bloodGroup: 'AB+',
  nationality: 'Indian',
  admissionDate: '2021-06-01',
  contactEmail: 'a.very.long.family.address.for.the.school@school.test',
  mobile: { countryCode: '91', number: '9000000001' },
  alternateNumber: '9000000002',
  address: {
    line1: '12 Temple Road, Near the Government Lake',
    line2: null,
    countryId: 'in',
    stateId: 'ka',
    cityId: 'blr',
    pincode: '560066',
  },
  guardians: [
    {
      id: 'g1',
      firstName: 'Meena'.repeat(10),
      lastName: null,
      relation: 4,
      phone: { countryCode: '91', number: '9000000003' },
      alternatePhone: null,
      email: 'grandparent.of.the.student.with.a.long.name@school.test',
      occupation: 'Agriculturist',
      isPrimary: true,
      isEmergencyContact: true,
      version: 1,
    },
    // No login yet, and not the primary, so the card says so and offers to remove them.
    {
      id: 'g2',
      firstName: 'Venkata',
      lastName: 'Subrahmanyeswara'.repeat(3),
      relation: 1,
      phone: { countryCode: '91', number: '9000000004' },
      alternatePhone: null,
      email: null,
      occupation: null,
      isPrimary: false,
      isEmergencyContact: false,
      version: 1,
    },
  ],
  identity: { aadhaarMasked: 'XXXX XXXX 1234', birthCertificateNumber: null },
  status: 1,
  version: 1,
};

/** STU-03's student with a star the teacher gave and one with a long reason that another gave. */
const STARS = {
  stars: { total: 2, silver: 0, gold: 1, platinum: 1 },
  achievements: [
    {
      id: 'a1',
      tier: 2,
      description: 'Led the morning assembly',
      createdBy: { id: 'p1' },
      createdAt: '2026-12-01T06:00:00.000Z',
    },
    {
      id: 'a2',
      tier: 3,
      description: 'Interschool' + 'ScienceExhibition'.repeat(8),
      createdBy: { id: 'p9' },
      createdAt: '2026-11-10T06:00:00.000Z',
    },
  ],
};

/** STF-03 with every part given, as long as the record allows where nothing breaks it. */
const TEACHING = {
  id: 't1',
  academicYearId: 'y26',
  section: { id: 's1', className: 'Class 11', displayName: 'Saraswathi'.repeat(3) },
  subject: { id: 'm', name: 'Mathematics'.repeat(10).slice(0, 100) },
};
const STAFF = {
  id: 'm1',
  homeInstitutionId: 'i1',
  person: { id: 'p9', email: 'a.very.long.staff.address.for.the.school.office@staff.test' },
  employeeCode: 'EMPLOYEE' + '1234567890'.repeat(2),
  firstName: 'Venkatanarasimha'.repeat(3),
  lastName: 'Lakshmipathi'.repeat(4),
  gender: 2,
  dateOfBirth: '1990-05-17',
  bloodGroup: 'AB-',
  nationality: 'Indian',
  photoFileId: 'f9',
  designationId: 'd1',
  classCategoryId: 'cat1',
  aadhaarMasked: 'XXXX XXXX 1234',
  mobile: { countryCode: '91', number: '9000000011' },
  alternateNumber: '9000000012',
  address: {
    line1: '4 Lake Road, Behind the Old Post Office',
    line2: null,
    countryId: 'in',
    stateId: 'ka',
    cityId: 'blr',
    pincode: '560002',
  },
  joiningDate: '2020-06-01',
  resignationDate: null,
  employmentType: 1,
  educations: [
    {
      degree: 'Bachelor' + 'OfEducation'.repeat(5),
      qualification: 'Graduate',
      specialization: 'Mathematics',
      institutionName: 'Government College of Teacher Education',
      yearOfPassing: 2012,
    },
  ],
  emergencyContacts: [
    {
      contactName: 'Arun'.repeat(10),
      relation: 'Brother',
      phone: { countryCode: '91', number: '9000000013' },
      alternateNumber: '9000000014',
      isPrimary: true,
    },
  ],
  subjectIds: ['d'],
  institutionIds: [],
  classTeachers: [],
  isBlocked: false,
  status: 1,
  version: 2,
};

/** STF-14: a picture and a PDF, with a title and a file name that break nowhere. */
const DOCUMENTS = [
  {
    id: 'doc1',
    title: 'Appointment' + 'Letter'.repeat(20),
    file: {
      id: 'f9',
      contentType: 'image/png',
      sizeBytes: 2048,
      fileName: 'scan'.repeat(30) + '.png',
    },
    createdAt: '2026-06-01T06:00:00.000Z',
  },
  {
    id: 'doc2',
    title: 'Degree certificate',
    file: { id: 'f8', contentType: 'application/pdf', sizeBytes: 4096, fileName: 'degree.pdf' },
    createdAt: '2026-05-10T06:00:00.000Z',
  },
];

/** ATT-01's taken register: a long name, and a mark of each kind that the summary counts. */
const ROSTER = {
  date: '2026-12-01',
  isHoliday: false,
  holidayTitle: null,
  canMark: false,
  existingSession: {
    id: 'r1',
    version: 2,
    submittedBy: { displayName: 'Chandrashekharaiah'.repeat(3) },
    submittedAt: '2026-12-01T04:45:00.000Z',
  },
  students: ['Asha', 'Venkateshwaramurthy'.repeat(3), 'Chetan', 'Divya', 'Esha'].map((firstName, index) => ({
    studentId: `st${index + 1}`,
    studentEnrolmentId: `e${index + 1}`,
    rollNumber: String(index + 1),
    firstName,
    lastName: 'Rao',
    photoFileId: null,
    attendanceStatus: index + 1,
  })),
};

/** A teacher's papers: the longest of them to mark and invigilate, and one only to invigilate. */
const MY_PAPERS = [
  { ...PAPERS[0]!, exam: { id: 'x2', name: EXAMS[1]!.name }, duties: ['subjectTeacher', 'invigilator'] },
  { ...PAPERS[1]!, exam: { id: 'x2', name: EXAMS[1]!.name }, duties: ['invigilator'] },
];

/** The marks sheet of a paper: the roll of a register, with marks, an Absent and students still to be marked. */
const marksSheet = (paperId: string, sheetStatus: number) => ({
  sheet: {
    id: `ms-${paperId}`,
    version: 2,
    sheetStatus,
    lockedBy: sheetStatus === 3 ? { displayName: 'Chandrashekharaiah'.repeat(3) } : null,
  },
  paper: { id: paperId, examId: 'x2', sectionId: 's1', maxMarks: 1000, passingMarks: 350 },
  roster: ROSTER.students,
  lines: [
    { studentEnrolmentId: 'e1', isAbsent: false, obtainedMarks: 999.75, remarks: null },
    { studentEnrolmentId: 'e2', isAbsent: true, obtainedMarks: null, remarks: null },
  ],
});

/** Two sheets to check, one with the longest names there may be. */
const SHEETS = ['pp1', 'pp2'].map((paperId, index) => ({
  id: `ms-${paperId}`,
  institutionId: 'i1',
  sheetStatus: 2,
  exam: { id: 'x2', name: index ? 'Unit test 1' : 'Halfyearlyexamination'.repeat(4) },
  paper: {
    id: paperId,
    subject: PAPERS[index]!.subject,
    sectionName: PAPERS[index]!.sectionName,
    className: PAPERS[index]!.className,
    examDate: PAPERS[index]!.examDate,
  },
  enteredBy: { displayName: 'Venkatanarasimha'.repeat(3) },
  submittedAt: '2026-07-22T04:30:00.000Z',
  submittedBy: { displayName: 'Venkatanarasimha'.repeat(3) },
  studentCount: 40,
  absentCount: 2,
}));

/** A section's results: its two papers, and a roll with a student who has marks and ones who have none. */
const RESULTS = {
  papers: PAPERS.map(({ id, subject, maxMarks }, index) => ({
    id,
    subject,
    maxMarks,
    sheetStatus: index ? null : 2,
  })),
  students: ROSTER.students.map(({ studentId, rollNumber, firstName, lastName, photoFileId }, index) => ({
    studentId,
    rollNumber,
    firstName,
    lastName,
    photoFileId,
    totalObtained: index < 2 ? 999.75 : 0,
    totalMax: index < 2 ? 1000 : 0,
    percentage: index < 2 ? 99.98 : null,
    gradeName: index < 2 ? 'Outstanding'.repeat(4) : null,
    isPassed: index < 2 ? index === 0 : null,
    marks: index < 2 ? [{ examPaperId: 'pp1', isAbsent: false, obtainedMarks: 999.75 }] : [],
  })),
};

/** What publishing that section would publish: one paper not verified, one not started, and no grade bands. */
const PREVIEW = {
  totalStudents: 2,
  passedStudents: 1,
  classAveragePercentage: 99.98,
  publication: null,
  blockers: [
    {
      code: 'SHEETS_NOT_LOCKED',
      papers: PAPERS.map(({ id, subject }, index) => ({
        examPaperId: id,
        subject,
        sheetStatus: index ? null : 2,
      })),
    },
    { code: 'NO_GRADE_BANDS' },
  ],
};

/** A student's year: a published result with the longest names, and one only the school sees. */
const STUDENT_RESULTS = {
  studentId: 'st1',
  academicYearId: 'y26',
  years: [{ id: 'y26', name: '2026-2027', isCurrent: true }],
  results: [false, true].map((published, index) => ({
    exam: { id: EXAMS[index]!.id, name: EXAMS[index]!.name, examType: EXAMS[index]!.examType },
    publishedAt: published ? '2026-08-01T04:30:00.000Z' : null,
    totalObtained: 999.75,
    totalMax: 1050,
    percentage: 95.21,
    gradeName: 'Outstanding'.repeat(4),
    isPassed: true,
    subjects: [
      {
        subject: PAPERS[0]!.subject.name,
        maxMarks: 1000,
        obtainedMarks: 999.75,
        isAbsent: false,
        verifiedBy: 'Chandrashekharaiah'.repeat(3),
      },
      { subject: 'Drawing', maxMarks: 50, obtainedMarks: null, isAbsent: true, verifiedBy: null },
    ],
  })),
};

/** October 2026 of a student: a day of each kind, and a holiday with a long name. */
const OCTOBER = {
  month: '2026-10',
  summary: {
    presentDays: 14,
    absentDays: 2,
    lateDays: 1,
    halfDays: 1,
    leaveDays: 1,
    holidays: 2,
    notMarkedDays: 6,
    attendancePercentage: 81.6,
  },
  yearToDate: { attendancePercentage: 92.4 },
  days: Array.from({ length: 31 }, (_, index) => {
    const kinds = ['present', 'absent', 'late', 'half_day', 'leave', 'holiday', 'not_marked', 'not_enrolled'];
    return {
      date: `2026-10-${String(index + 1).padStart(2, '0')}`,
      dayStatus: kinds[index % kinds.length],
      isWeekend: index % 7 === 3,
      holidayTitle:
        index % kinds.length === 5 ? 'Mahatma Gandhi Jayanti and the founders of the school' : null,
    };
  }),
};

const OCTOBER_DAY = {
  date: '2026-10-05',
  dayStatus: 'leave',
  isWeekend: false,
  holidayTitle: null,
  section: { id: 's1', name: 'A', className: 'Class 11' },
  markedBy: { displayName: 'Meera Nair' },
  markedAt: '2026-10-05T04:45:00.000Z',
  lastCorrectedAt: null,
};

/** A diary entry whose words are as long as they may be, with nowhere to break them. */
const DIARY_ENTRY = {
  id: 'd1',
  version: 1,
  sectionId: 's1',
  subject: { id: 'sub1', name: 'EnvironmentalScience'.repeat(5) },
  diaryDate: '2026-12-28',
  description: `Read pages 12 to 14.\n${'Photosynthesis'.repeat(20)}`,
  teacher: { id: 'm1', displayName: 'Chandrashekharaiah'.repeat(3) },
};

/** A week whose names are as long as they may be, with nowhere to break them. */
const TIMETABLE = [
  {
    id: 't1',
    sectionId: 's1',
    sectionName: 'Saraswathi'.repeat(3),
    className: 'Vivekananda'.repeat(6).slice(0, 60),
    dayOfWeek: 1,
    timeSlot: PERIODS[0]!,
    isBreak: false,
    subject: { id: 'm', name: SUBJECTS[1]!.name },
    teacher: { id: 'm1', displayName: 'Chandrashekharaiah'.repeat(3) },
    version: 1,
  },
  {
    id: 't2',
    sectionId: 's1',
    sectionName: 'Saraswathi'.repeat(3),
    className: 'Vivekananda'.repeat(6).slice(0, 60),
    dayOfWeek: 1,
    timeSlot: PERIODS[1]!,
    isBreak: true,
    subject: null,
    teacher: null,
    version: 1,
  },
];

const FEE_STRUCTURE = {
  id: 'fs1',
  institutionId: 'i1',
  academicYearId: 'y26',
  classId: 'c11',
  sectionId: null,
  applyTo: 1,
  totalAmount: '999999999.99',
  categories: [
    {
      id: 'cat1',
      // As long as a category's name may be, with nowhere to break it.
      categoryName: 'Transportation'.repeat(5).slice(0, 60),
      amount: '999999999.99',
      discountAmount: '0.00',
      displayOrder: 1,
    },
    { id: 'cat2', categoryName: 'Books', amount: '2500.00', discountAmount: '2500.00', displayOrder: 2 },
  ],
  instalments: [
    { instalmentNo: 1, dueDate: '2026-07-01' },
    { instalmentNo: 2, dueDate: '2026-11-01' },
  ],
  version: 1,
};

const FEE_STUDENT = {
  studentId: 'st1',
  firstName: 'Venkateshwara',
  lastName: 'Subramanya',
  photoFileId: null,
  admissionNo: 'ADM-2026-000123456',
  rollNumber: '7',
  sectionName: 'Saraswathi'.repeat(3),
  account: { paidAmount: '1000.00', balanceAmount: '999999999.99', paymentStatus: 2 },
};

const FEE_SUMMARY = {
  ...envelope({
    summary: {
      studentCount: 2,
      totalFeesAmount: '999999999999.99',
      paidAmount: '888888888888.88',
      pendingAmount: '111111111111.11',
      owingStudentCount: 2,
    },
    students: [FEE_STUDENT, { ...FEE_STUDENT, studentId: 'st2', rollNumber: '8', account: null }],
  }),
  meta: { page: 1, limit: 20, totalItems: 2, totalPages: 1 },
};

const FEE_ACCOUNT_DATA = {
  id: 'a1',
  version: 1,
  academicYearId: 'y26',
  summary: {
    totalPayableAmount: '999999999.99',
    paidAmount: '1000.00',
    balanceAmount: '999998999.99',
    paymentStatus: 2,
  },
  breakdown: {
    lines: [
      {
        categoryId: 'cat1',
        categoryName: FEE_STRUCTURE.categories[0]!.categoryName,
        baseAmount: '999999999.99',
        structureDiscountAmount: '2000.00',
        studentDiscountAmount: '500.00',
        netAmount: '999997499.99',
      },
    ],
    baseAmount: '999999999.99',
    categoryDiscountAmount: '2500.00',
    additionalConcessionAmount: '5000.00',
    // As long as a note may be, with nowhere to break it.
    concessionNote: 'Sibling'.repeat(80).slice(0, 500),
  },
  instalments: [
    {
      instalmentNo: 1,
      dueDate: '2026-07-01',
      amountDue: '499999999.99',
      amountPaid: '1000.00',
      status: 'partially_paid',
    },
    {
      instalmentNo: 2,
      dueDate: '2026-11-01',
      amountDue: '500000000.00',
      amountPaid: '0.00',
      status: 'due',
    },
  ],
  receipts: [
    {
      id: 'r1',
      receiptNo: `${'SVHPHS'.repeat(8)}/2026-27/000001`,
      amount: '1000.00',
      paidDate: '2026-06-10',
      paymentMode: 2,
      referenceNo: 'REF'.repeat(33),
      receiptStatus: 0,
      isPdfReady: true,
      note: 'Note'.repeat(125),
      cancelReason: 'Reason'.repeat(83),
    },
  ],
};

const FEE_ACCOUNT = {
  ...envelope(FEE_ACCOUNT_DATA),
  meta: {
    years: [
      { id: 'y27', name: '2027-2028 (provisional)', isCurrent: false },
      { id: 'y26', name: '2026-2027', isCurrent: true },
    ],
  },
};

async function schoolApi(page: Page) {
  const account = { userType: null as number | null, activeContext: null as object | null, language: 'en' };
  const me = () =>
    envelope({
      userType: account.userType,
      session: { activeContext: account.activeContext },
      person: {
        id: 'p1',
        email: 'priya@school.test',
        firstName: 'Priya',
        lastName: 'Sharma',
        preferredLanguage: account.language,
      },
      contexts: [admin, parent],
    });
  const tokens = () => envelope({ accessToken: 'school-1' });

  await mockApi(page, 'me', (route) => {
    if (route.request().method() === 'PATCH') {
      account.language = (route.request().postDataJSON() as { preferredLanguage: string }).preferredLanguage;
    }
    return me();
  });
  await mockApi(page, 'auth/otp', () => envelope({ resendAfterSeconds: 60, expiresInSeconds: 600 }), 202);
  await mockApi(page, 'auth/otp/verify', tokens);
  await mockApi(page, 'auth/context', (route) => {
    const { roleCode } = route.request().postDataJSON() as { roleCode: number };
    account.userType = roleCode;
    account.activeContext = roleCode === 3 ? admin : parent;
    return envelope({ accessToken: 'school-2', userType: roleCode, activeContext: account.activeContext });
  });
  await mockApi(page, 'auth/logout', () => envelope(null));
  await mockApi(page, 'institutions', () =>
    envelope([
      institution,
      {
        id: 'i2',
        code: 'SVPUC',
        name: 'Sri Vidya Pre-University College',
        // As long as a place may be, with nowhere to break it.
        place: 'Venkateshwara'.repeat(8).slice(0, 100),
        boardCode: null,
      },
    ]),
  );
  await mockApi(page, 'institutions/i1', () => envelope(institution));
  // The staff member is an Admin at their home Institution, so that the card shows its longest button.
  for (const [id, held] of [
    ['i1', ['m1']],
    ['i2', []],
  ] as const) {
    await mockApi(page, `institutions/${id}/admins?*`, () => ({
      ...envelope(held.map((staffMemberId) => ({ institutionId: id, staffMemberId }))),
      meta: { page: 1, limit: 100, totalItems: held.length, totalPages: 1 },
    }));
  }
  await mockApi(page, 'academic-years?*', () => envelope(YEARS));
  await mockApi(page, 'timetable/time-slots?*', () => envelope(PERIODS));
  await mockApi(page, 'timetable/entries?*', () => envelope(TIMETABLE));
  await mockApi(page, 'subjects', () => envelope(SUBJECTS));
  await mockApi(page, 'grade-bands?*', () => envelope(BANDS));
  await mockApi(page, 'exams?*', () => envelope(EXAMS));
  await mockApi(page, 'exams/x2/papers', () => envelope(PAPERS));
  await mockApi(page, 'exam-papers?*', () => envelope(MY_PAPERS));
  await mockApi(page, 'exam-papers/pp1/marks-sheet', () => envelope(marksSheet('pp1', 2)));
  await mockApi(page, 'exam-papers/pp2/marks-sheet', () => envelope(marksSheet('pp2', 3)));
  await mockApi(page, 'marks-sheets?*', () => envelope(SHEETS));
  await mockApi(page, 'exams/x2/results?*', () => envelope(RESULTS));
  await mockApi(page, 'students/st1/results', () => envelope(STUDENT_RESULTS));
  await mockApi(page, 'exams/x2/results/preview?*', () => envelope(PREVIEW));
  await mockApi(page, 'classes?*', () => envelope(CLASSES));
  await mockApi(page, 'institutions/i1/fee-receipt', () => envelope(RECEIPT));
  await mockApi(page, 'fee-structures?*', () => envelope(FEE_STRUCTURE));
  await mockApi(page, 'fee-structures/fs1', () => envelope(FEE_STRUCTURE));
  await mockApi(page, 'fees/summary?*', () => FEE_SUMMARY);
  await mockApi(page, 'students/st1/fee-account', () => FEE_ACCOUNT);
  await mockApi(page, 'students/st1/fee-account?*', () => FEE_ACCOUNT);
  await mockApi(page, 'classes/c11/sections', () => envelope(SECTIONS));
  await mockApi(page, 'classes/c6/sections', () => envelope([{ ...SECTIONS[0], id: 's6', classId: 'c6' }]));
  await mockApi(page, 'attendance/sections?*', () =>
    envelope([{ classId: 'c11', className: 'Class 11', sections: [{ id: 's1', displayName: 'A' }] }]),
  );
  await mockApi(page, 'attendance/roster?*', () => envelope(ROSTER));
  await mockApi(page, 'diary-entries?*', () => envelope([DIARY_ENTRY]));
  await mockApi(page, 'diary-subjects?*', () => envelope([DIARY_ENTRY.subject]));
  await mockApi(page, 'students/st1/attendance?*', () => envelope(OCTOBER));
  await mockApi(page, 'students/st1/attendance/days/*', () => envelope(OCTOBER_DAY));
  await mockApi(page, 'students?*', () => ({
    ...envelope([STUDENT]),
    meta: { page: 1, limit: 20, totalItems: 41, totalPages: 3 },
  }));
  await mockApi(page, 'students/st1', () => envelope(PROFILE));
  await mockApi(page, 'students/st1/achievements', () => envelope(STARS));
  await mockApi(page, 'staff?*', () => ({
    ...envelope([STAFF]),
    meta: { page: 1, limit: 20, totalItems: 41, totalPages: 3 },
  }));
  await mockApi(page, 'staff/m1', () => envelope(STAFF));
  await mockApi(page, 'staff/m1/documents', () => envelope(DOCUMENTS));
  await mockApi(page, 'teaching-assignments?*', () => ({
    ...envelope([TEACHING]),
    meta: { page: 1, limit: 100, totalItems: 1, totalPages: 1 },
  }));
  await mockApi(page, 'masters/designations', () =>
    envelope([{ id: 'd1', name: 'SeniorAssistantTeacher'.repeat(3) }]),
  );
  await mockApi(page, 'files/f9/download', () => envelope({ url: 'https://cdn.test/photo.png' }));
  await page.route('https://cdn.test/photo.png', (route) =>
    route.fulfill({ status: 200, contentType: 'image/png', body: PNG }),
  );
  await mockApi(page, 'masters/class-categories', () => envelope([PRIMARY, PRE_UNIVERSITY]));
  await mockApi(page, 'masters/predefined-classes?*', (route) =>
    envelope(
      route.request().url().endsWith('cat2')
        ? [{ id: 'p11', name: 'PU 1' }]
        : [
            { id: 'p6', name: 'Class 6' },
            { id: 'p7', name: 'Class 7' },
            // As long as a name may be, with nowhere to break it.
            { id: 'p8', name: 'Vidyaratna'.repeat(6) },
          ],
    ),
  );
  await mockApi(page, 'masters/countries', () => envelope([{ id: 'in', name: 'India' }]));
  await mockApi(page, 'masters/states?*', () => envelope([{ id: 'ka', name: 'Karnataka' }]));
  await mockApi(page, 'masters/cities?*', () => envelope([{ id: 'blr', name: 'Bengaluru Urban' }]));
  await mockApi(page, 'home?*', (route) =>
    envelope(route.request().url().includes('studentId') ? CHILD_HOME : ADMIN_HOME),
  );
  await mockApi(page, 'events?*', (route) =>
    envelope(route.request().url().includes('holidays=true') ? EVENTS.slice(1) : EVENTS),
  );
  for (const event of EVENTS) await mockApi(page, `events/${event.id}`, () => envelope(event));
  await mockApi(page, 'notes', () => envelope(NOTES));
  await mockApi(page, 'checklists', () => envelope([CHECKLIST]));
  await mockApi(page, 'checklists/k1', () => envelope(CHECKLIST));
  const inbox = { notices: [...NOTICES], categories: [] as object[] };
  const unread = () => inbox.notices.filter((notice) => !notice.isRead).length;
  await mockApi(page, 'notifications?*', (route) => {
    if (route.request().method() === 'DELETE') {
      const deleted = inbox.notices.length;
      inbox.notices = [];
      return envelope({ deleted });
    }
    return { ...envelope(inbox.notices), meta: { limit: 20, nextCursor: null, hasMore: false } };
  });
  await mockApi(page, 'notifications/unread-count', () => envelope({ count: unread() }));
  await mockApi(page, 'notifications/n1/read', () => {
    inbox.notices = inbox.notices.map((notice) => ({ ...notice, isRead: true }));
    return envelope(inbox.notices[0]);
  });
  await mockApi(page, 'me/notification-preferences', (route) => {
    if (route.request().method() === 'PUT') {
      inbox.categories = (route.request().postDataJSON() as { categories: object[] }).categories;
    }
    return envelope({ categories: inbox.categories });
  });
  return account;
}

async function signInByCode(page: Page) {
  await pressSendCode(page, /Send code|कोड भेजें/);
  await page.getByLabel(/Digit 1 of 6|6 में से अंक 1/).pressSequentially('482017');
}

test('a school user signs in with the email code alone, chooses a role and can switch it', async ({
  page,
}) => {
  await schoolApi(page);
  await page.goto('/login/');
  expect(await axeViolations(page)).toEqual([]);

  await page.getByLabel('Email address').fill('priya@school.test');
  await signInByCode(page);
  await expect(page).toHaveURL(/\/school\/choose-role\/$/);
  await expect(page.getByRole('heading', { name: 'Choose a role' })).toBeVisible();
  await expect(page).toHaveTitle('Choose a role · Bravynix ERP');
  expect(await axeViolations(page)).toEqual([]);

  await page.getByRole('button', { name: /Institution Admin/ }).click();
  await expect(page).toHaveURL(/\/school\/home\/$/);
  await expect(page.getByText('1,240', { exact: true })).toBeVisible();
  await expect(page).toHaveTitle('Home · Bravynix ERP');
  expect(await axeViolations(page)).toEqual([]);

  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Profile' }).click();
  await expect(page.getByRole('heading', { name: 'Profile' })).toBeVisible();
  await expect(page).toHaveTitle('Profile · Bravynix ERP');
  expect(await axeViolations(page)).toEqual([]);

  await page.getByRole('button', { name: 'Institution Admin, Switch role' }).click();
  await expect(page.getByRole('dialog', { name: 'Switch role' })).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);
  await page.getByRole('button', { name: /Parent \/ Student/ }).click();
  await expect(page.getByRole('button', { name: 'Parent / Student, Switch role' })).toBeVisible();
  await expect(page).toHaveURL(/\/school\/home\/$/);
  await expect(page.getByText('Diya today')).toBeVisible();
  await expect(page.getByText('1,240', { exact: true })).toHaveCount(0);
  expect(await axeViolations(page)).toEqual([]);

  await page.getByRole('banner').getByRole('button', { name: 'Log out' }).click();
  await expect(page).toHaveURL(/\/login\/$/);
});

test('the language picked at sign-in is read on every page and saved to the account', async ({ page }) => {
  const account = await schoolApi(page);
  await page.goto('/login/');
  await page.getByRole('combobox', { name: 'Language' }).selectOption('hi');
  await expect(page.getByRole('heading', { name: 'फिर से स्वागत है' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi');

  await page.getByLabel('ईमेल पता').fill('priya@school.test');
  await signInByCode(page);
  await expect(page.getByRole('heading', { name: 'भूमिका चुनें' })).toBeVisible();
  await expect.poll(() => account.language).toBe('hi');
  expect(await axeViolations(page)).toEqual([]);
});

test('the bell leads to the inbox, where a notice is read, cleared and its alerts switched off', async ({
  page,
}) => {
  const account = await schoolApi(page);
  account.userType = 3;
  account.activeContext = admin;
  await page.unroute('http://localhost:3000/v1/auth/refresh');
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));

  await page.goto('/school/home/');
  await page.getByRole('banner').getByRole('link', { name: 'Notifications, 1 unread' }).click();
  await expect(page).toHaveURL(/\/school\/notifications\/$/);
  await expect(page).toHaveTitle('Notifications · Bravynix ERP');
  await expect(page.getByRole('tab')).toHaveText(['Only for you', 'All', 'All teachers', 'All students']);
  expect(await axeViolations(page)).toEqual([]);

  await page.getByRole('button', { name: /Parent-teacher meeting/ }).click();
  await expect(
    page.getByRole('banner').getByRole('link', { name: 'Notifications', exact: true }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Clear all' }).click();
  await expect(page.getByRole('dialog', { name: 'Clear notifications?' })).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);
  await page.getByRole('dialog').getByRole('button', { name: 'Clear' }).click();
  await expect(page.getByRole('heading', { name: 'Nothing here yet' })).toBeVisible();

  await page.getByRole('link', { name: 'Notification settings' }).click();
  await expect(page).toHaveURL(/\/school\/notifications\/settings\/$/);
  await expect(page).toHaveTitle('Notification settings · Bravynix ERP');
  const events = page.getByRole('switch', { name: 'Events and holidays' });
  await expect(events).toBeChecked();
  expect(await axeViolations(page)).toEqual([]);
  await events.click();
  await expect(events).not.toBeChecked();
  await page.getByRole('link', { name: 'Back' }).click();
  await expect(page).toHaveURL(/\/school\/notifications\/$/);
});

test('the events of a month are reached from Home, narrowed to the holidays and opened', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-05T09:00:00+05:30'));
  const account = await schoolApi(page);
  account.userType = 3;
  account.activeContext = admin;
  await page.unroute('http://localhost:3000/v1/auth/refresh');
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));

  await page.goto('/school/home/');
  await page.getByRole('link', { name: 'See all: Upcoming Events' }).click();
  await expect(page).toHaveTitle('Events · Bravynix ERP');
  await expect(page.getByRole('heading', { level: 2, name: 'January 2027' })).toBeVisible();
  await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(2);
  expect(await axeViolations(page)).toEqual([]);

  await page.getByRole('tab', { name: 'Holidays' }).click();
  await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(1);
  await expect(page).toHaveURL(/show=holidays/);

  // The whole row opens the event.
  await page
    .getByRole('main')
    .getByRole('listitem')
    .click({ position: { x: 5, y: 5 } });
  await expect(page.getByRole('heading', { level: 1, name: 'Sankranti holiday' })).toBeVisible();
  await expect(page.getByText('14-01-2027 to 16-01-2027')).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);

  await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Events' }).click();
  await expect(page).toHaveURL(/\/school\/events\/\?month=2027-01$/);
});

test('a teacher writes a note, pins it, changes it and deletes it', async ({ page }) => {
  const account = await schoolApi(page);
  account.userType = 4;
  account.activeContext = teacher;
  await page.unroute('http://localhost:3000/v1/auth/refresh');
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  const sent: { method: string; body: unknown }[] = [];
  let held: (typeof NOTES)[number][] = [];
  const written = (body: object) => ({ ...NOTES[1]!, id: 'n9', ...body });
  await mockApi(page, 'notes', (route) => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON() as object;
      sent.push({ method: 'POST', body });
      held = [written(body)];
      return envelope(held[0]);
    }
    return envelope(held);
  });
  await mockApi(page, 'notes/n9', (route) => {
    const method = route.request().method();
    const body = method === 'PATCH' ? (route.request().postDataJSON() as object) : null;
    sent.push({ method, body });
    if (method === 'DELETE') {
      held = [];
      return envelope({ id: 'n9' });
    }
    held = [{ ...held[0]!, ...body }];
    return envelope(held[0]);
  });

  await page.goto('/school/notes/');
  await expect(page.getByRole('heading', { name: 'No notes yet' })).toBeVisible();
  await page.getByRole('link', { name: 'Add note' }).click();
  await expect(page).toHaveTitle('New note · Bravynix ERP');
  await page.getByRole('button', { name: 'Save' }).click();
  // What is missing takes the keyboard.
  await expect(page.getByRole('textbox', { name: /^Note/ })).toBeFocused();
  await page.getByLabel('Title (optional)').fill('Trip');
  await page.getByRole('textbox', { name: /^Note/ }).fill('Collect consent forms\nBy Friday');
  expect(await axeViolations(page)).toEqual([]);
  await page.getByRole('button', { name: 'Save' }).click();

  await expect(page).toHaveURL(/\/school\/notes\/$/);
  expect(await axeViolations(page)).toEqual([]);
  // The whole row opens the note.
  await page
    .getByRole('main')
    .getByRole('listitem')
    .click({ position: { x: 20, y: 60 } });
  await expect(page).toHaveTitle('Note · Bravynix ERP');
  await expect(page.getByRole('heading', { level: 1, name: 'Trip' })).toBeVisible();
  // The lines are kept.
  expect(await page.getByText('Collect consent forms').innerText()).toBe('Collect consent forms\nBy Friday');
  await page.getByRole('button', { name: 'Pin note' }).press('Enter');
  // The button keeps the keyboard, under its new name.
  await expect(page.getByRole('button', { name: 'Unpin note' })).toBeFocused();
  expect(await axeViolations(page)).toEqual([]);

  await page.getByRole('link', { name: 'Edit note' }).click();
  await expect(page).toHaveTitle('Edit note · Bravynix ERP');
  await page.getByLabel('Title (optional)').fill('');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Note' })).toBeVisible();

  await page.getByRole('button', { name: 'Delete note' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page).toHaveURL(/\/school\/notes\/$/);
  await expect(page.getByRole('heading', { name: 'No notes yet' })).toBeVisible();
  expect(sent).toEqual([
    { method: 'POST', body: { title: 'Trip', content: 'Collect consent forms\nBy Friday' } },
    { method: 'PATCH', body: { isPinned: true } },
    { method: 'PATCH', body: { title: null, content: 'Collect consent forms\nBy Friday' } },
    { method: 'DELETE', body: null },
  ]);
});

test('a parent makes a checklist, ticks it off, adds a point and deletes it', async ({ page }) => {
  // What a phone on its side shows: the dialogs have to scroll.
  await page.setViewportSize({ width: 640, height: 360 });
  const account = await schoolApi(page);
  account.userType = 5;
  account.activeContext = parent;
  await page.unroute('http://localhost:3000/v1/auth/refresh');
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  const sent: { method: string; url: string; body: unknown }[] = [];
  let title = '';
  let points: { id: string; position: number; text: string; isDone: boolean }[] = [];
  const held = () => {
    const done = points.filter((point) => point.isDone).length;
    return {
      id: 'k9',
      title,
      progress: { done, total: points.length, percent: Math.round((done * 100) / points.length) },
      status: done === points.length ? 2 : 1,
      updatedAt: '2027-01-02T04:30:00.000Z',
      items: points,
    };
  };
  const add = (text: string) =>
    points.push({ id: `p${points.length + 1}`, position: points.length, text, isDone: false });
  await mockApi(page, 'checklists', (route) => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON() as { title: string; items: string[] };
      sent.push({ method: 'POST', url: 'checklists', body });
      title = body.title;
      body.items.forEach(add);
      return envelope(held());
    }
    return envelope(title ? [held()] : []);
  });
  const answer = (route: Route) => {
    const request = route.request();
    const url = new URL(request.url()).pathname.replace('/v1/', '');
    const method = request.method();
    const body = request.postData() ? (request.postDataJSON() as Record<string, unknown>) : null;
    if (method !== 'GET') sent.push({ method, url, body });
    if (url.endsWith('mark-all-done')) points = points.map((point) => ({ ...point, isDone: true }));
    else if (url.endsWith('/items')) add(body!.text as string);
    else if (url.includes('/items/')) {
      const id = url.split('/').at(-1);
      points =
        method === 'DELETE'
          ? points.filter((point) => point.id !== id)
          : points.map((point) => (point.id === id ? { ...point, ...body } : point));
    } else if (method === 'PATCH') title = body!.title as string;
    else if (method === 'DELETE') title = '';
    return envelope(method === 'DELETE' && url === 'checklists/k9' ? { id: 'k9' } : held());
  };
  for (const path of [
    'checklists/k9',
    'checklists/k9/items',
    'checklists/k9/items/*',
    'checklists/k9/mark-all-done',
  ]) {
    await mockApi(page, path, answer);
  }

  await page.goto('/school/checklists/');
  await expect(page.getByRole('heading', { name: 'No checklists yet' })).toBeVisible();
  await page.getByRole('link', { name: 'Add checklist' }).click();
  await expect(page).toHaveTitle('New checklist · Bravynix ERP');
  await page.getByRole('button', { name: 'Save' }).click();
  // What is missing takes the keyboard.
  await expect(page.getByRole('textbox', { name: /^Title/ })).toBeFocused();
  await page.getByRole('textbox', { name: /^Title/ }).fill('Annual Day');
  await page.getByRole('button', { name: 'Add another point' }).press('Enter');
  await expect(page.getByRole('textbox', { name: 'Point 2' })).toBeFocused();
  await page.keyboard.type('Call the bus');
  // What is said under a point's box leaves the button that removes it beside the box.
  await page.getByRole('textbox', { name: 'Point 2' }).fill('');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Add at least one point.')).toBeVisible();
  const centre = async (control: Locator) => {
    const box = (await control.boundingBox())!;
    return Math.round(box.y + box.height / 2);
  };
  expect(await centre(page.getByRole('button', { name: 'Remove point 1' }))).toBe(
    await centre(page.getByRole('textbox', { name: 'Point 1' })),
  );
  await page.getByRole('textbox', { name: 'Point 1' }).fill('Count chairs');
  await page.getByRole('textbox', { name: 'Point 2' }).fill('Call the bus');
  expect(await axeViolations(page)).toEqual([]);
  await page.getByRole('button', { name: 'Save' }).click();

  await expect(page).toHaveURL(/\/school\/checklists\/$/);
  await expect(page.getByText('0 of 2 done')).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);
  await page.getByRole('link', { name: 'Annual Day' }).click();
  await expect(page).toHaveTitle('Checklist · Bravynix ERP');
  // A tick on a slow line: every box is seen to wait for it, as in the app.
  let arrive = () => {};
  const slow = new Promise<void>((resolve) => (arrive = resolve));
  await page.route('http://localhost:3000/v1/checklists/k9/items/*', async (route) => {
    await slow;
    await route.fallback();
  });
  await page.getByRole('checkbox', { name: 'Count chairs' }).press('Space');
  const other = page.getByRole('checkbox', { name: 'Call the bus' });
  await expect(other).toHaveCSS('opacity', '0.6');
  await expect(other).toHaveCSS('cursor', 'not-allowed');
  arrive();
  await expect(other).toHaveCSS('opacity', '1');
  await expect(page.getByText('1 of 2 done')).toBeVisible();
  // The box keeps the keyboard.
  await expect(page.getByRole('checkbox', { name: 'Count chairs' })).toBeFocused();
  expect(await axeViolations(page)).toEqual([]);

  await page.getByRole('button', { name: 'Add point' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('textbox', { name: 'Point' })).toBeFocused();
  await page.keyboard.type('Buy tape');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('checkbox', { name: 'Buy tape' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add point' })).toBeFocused();

  await page.getByRole('button', { name: 'Rename checklist' }).click();
  await expect(dialog.getByRole('textbox', { name: 'Name' })).toBeFocused();
  await page.keyboard.type('Sports Day');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Sports Day' })).toBeVisible();

  await page.getByRole('button', { name: 'Remove point' }).nth(2).press('Enter');
  await expect(page.getByRole('checkbox', { name: 'Buy tape' })).toHaveCount(0);
  // The keyboard stays with the points.
  await expect(page.locator('body')).not.toBeFocused();
  await page.getByRole('button', { name: 'Mark all done' }).press('Enter');
  await expect(page.getByText('2 of 2 done')).toBeVisible();
  await expect(page.getByText('Completed')).toBeVisible();
  await expect(page.locator('body')).not.toBeFocused();

  await page.getByRole('button', { name: 'Delete checklist' }).click();
  await dialog.getByRole('button', { name: 'Delete' }).click();
  await expect(page).toHaveURL(/\/school\/checklists\/$/);
  await expect(page.getByRole('heading', { name: 'No checklists yet' })).toBeVisible();
  expect(sent).toEqual([
    {
      method: 'POST',
      url: 'checklists',
      body: { title: 'Annual Day', items: ['Count chairs', 'Call the bus'] },
    },
    { method: 'PATCH', url: 'checklists/k9/items/p1', body: { isDone: true } },
    { method: 'POST', url: 'checklists/k9/items', body: { text: 'Buy tape' } },
    { method: 'PATCH', url: 'checklists/k9', body: { title: 'Sports Day' } },
    { method: 'DELETE', url: 'checklists/k9/items/p3', body: null },
    { method: 'POST', url: 'checklists/k9/mark-all-done', body: null },
    { method: 'DELETE', url: 'checklists/k9', body: null },
  ]);
});

test('an Admin adds a holiday, changes it and deletes it', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-05T09:00:00+05:30'));
  const account = await schoolApi(page);
  account.userType = 3;
  account.activeContext = admin;
  await page.unroute('http://localhost:3000/v1/auth/refresh');
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  const sent: { method: string; body: unknown }[] = [];
  let held = { ...EVENTS[0]!, id: 'e9', title: 'Republic Day', version: 1 };
  await mockApi(
    page,
    'events',
    (route) => {
      sent.push({ method: 'POST', body: route.request().postDataJSON() });
      return envelope(held);
    },
    201,
  );
  await mockApi(page, 'events/e9', (route) => {
    const method = route.request().method();
    if (method !== 'GET') sent.push({ method, body: route.request().postDataJSON() });
    if (method === 'PATCH') held = { ...held, version: 2 };
    return envelope(held);
  });

  await page.goto('/school/events/?month=2027-01');
  await page.getByRole('link', { name: 'Add event' }).click();
  await expect(page).toHaveTitle('Add event · Bravynix ERP');
  await page.getByLabel('Title').fill('Republic Day');
  await page.getByRole('combobox', { name: /^Institution/ }).selectOption('i1');
  // The end follows a later start.
  await page.getByLabel('Starts').fill('2027-01-26');
  await expect(page.getByLabel('Ends')).toHaveValue('2027-01-26');
  await page.getByLabel('Duration').fill('1 Day Holiday');
  await page.getByRole('checkbox', { name: 'This is a holiday' }).check();
  await page.getByRole('button', { name: 'Save' }).click();
  // The first thing missing takes the keyboard.
  await expect(page.getByLabel('Kind of holiday')).toBeFocused();
  await expect(page.getByText('Choose who the holiday is for.')).toBeVisible();
  await page.getByLabel('Kind of holiday').selectOption('1');
  await page.getByRole('checkbox', { name: 'Students' }).check();
  await page.getByRole('checkbox', { name: 'Class 6' }).check();
  expect(await axeViolations(page)).toEqual([]);
  await page.getByRole('button', { name: 'Save' }).click();

  await expect(page).toHaveURL(/\/school\/events\/\?month=2027-01$/);
  await expect(page.getByText('Event saved')).toBeVisible();
  expect(sent[0]).toMatchObject({
    method: 'POST',
    body: {
      title: 'Republic Day',
      startDate: '2027-01-26',
      endDate: '2027-01-26',
      isHoliday: true,
      holidayType: 1,
      holidayPredefinedClassIds: ['p6'],
      scope: 2,
      institutionId: 'i1',
    },
  });

  await page.goto('/school/events/view/?id=e9');
  expect(await axeViolations(page)).toEqual([]);
  await page.getByRole('link', { name: 'Edit event' }).click();
  await page.getByLabel('Venue').fill('Main ground');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page).toHaveURL(/\/school\/events\/view\/\?id=e9$/);
  expect(sent[1]).toMatchObject({ method: 'PATCH', body: { version: 1, venue: 'Main ground' } });

  await page.getByRole('button', { name: 'Delete event' }).click();
  const dialog = page.getByRole('dialog');
  // Enter must not delete by accident.
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await dialog.getByRole('button', { name: 'Delete' }).click();
  await expect(page).toHaveURL(/\/school\/events\/\?month=2027-01$/);
  expect(sent[2]).toMatchObject({ method: 'DELETE' });
});

test('an Owner moves an event, the keyboard starting on the first choice each time', async ({ page }) => {
  const account = await schoolApi(page);
  account.userType = 2;
  account.activeContext = owner;
  await page.unroute('http://localhost:3000/v1/auth/refresh');
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  let moved: unknown;
  await mockApi(page, 'events/e1/scope', (route) => {
    moved = route.request().postDataJSON();
    return envelope({ ...EVENTS[0]!, scope: 1, institutionId: null, version: 2 });
  });

  await page.goto('/school/events/view/?id=e1');
  const dialog = page.getByRole('dialog');
  for (let time = 0; time < 2; time += 1) {
    await page.getByRole('button', { name: 'Change where it belongs' }).click();
    await expect(dialog.getByLabel('Belongs to')).toBeFocused();
    if (time === 0) await dialog.getByRole('button', { name: 'Cancel' }).click();
  }
  expect(await axeViolations(page)).toEqual([]);
  await dialog.getByLabel('Belongs to').selectOption('1');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toBeHidden();
  expect(moved).toEqual({ version: 1, scope: 1 });
});

test('each kind of person is sent from the other’s pages to their own', async ({ page }) => {
  const account = await schoolApi(page);
  account.userType = 3;
  account.activeContext = admin;
  await page.unroute('http://localhost:3000/v1/auth/refresh');
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));

  await page.goto('/societies/');
  await expect(page).toHaveURL(/\/school\/home\/$/);
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link')).toHaveText([
    'Home',
    'Attendance',
    'Diary',
    'Events',
    'Marks to verify',
    'My Notes',
    'My Checklists',
    'Notifications',
    'Profile',
    'Institutions',
    'Academic years',
    'Period timings',
    'Subjects',
    'Grade bands',
    'Manage Fees',
    'Fee receipt',
    'Exams',
    'Classes',
    'Teachers / Staff',
    'Students',
  ]);
  await page.goto('/');
  await expect(page).toHaveURL(/\/school\/home\/$/);
});

test('a Super Admin opening a school page goes to the dashboard', async ({ page }) => {
  await page.unroute('http://localhost:3000/v1/auth/refresh');
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'access-1' }));
  await page.goto('/school/profile/');
  await expect(page).toHaveURL(/\/dashboard\/$/);
});

/** How far the page scrolls sideways; 0 when everything fits. */
const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** How many tables are wider than the box around them, which hides their last columns. */
const cutTables = (page: Page) =>
  page.evaluate(
    () =>
      [...document.querySelectorAll('table')].filter(
        (table) => table.scrollWidth > table.parentElement!.clientWidth + 1,
      ).length,
  );

/** The words of the buttons that pass the edge of the card they are on. */
const buttonsPastCards = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('main .rounded-xl.border button')]
      .filter((button) => {
        const card = button.closest('.rounded-xl.border')!.getBoundingClientRect();
        return button.getBoundingClientRect().right > card.right + 1;
      })
      .map((button) => button.textContent),
  );

/** The room between the last code box and the inner edge of its card; negative when the boxes run out of it. */
const spareBesideLastBox = (page: Page) =>
  page
    .locator('input[inputmode="numeric"]')
    .last()
    .evaluate((box) => {
      const card = box.closest('form')!;
      return card.getBoundingClientRect().right - box.getBoundingClientRect().right;
    });

// The school pages by area, so that each test stays within its time in the slowest browser.
const SCHOOL_PAGES = {
  account: ['home', 'notifications', 'notifications/settings', 'profile'],
  setup: [
    'institutions',
    'institutions/view/?id=i1',
    'institutions/new',
    'institutions/edit/?id=i1',
    'academic-years',
    'period-timings',
    'subjects',
    'grade-bands',
    'fee-receipt',
    'classes',
    'classes/sections?institution=i1&class=c11',
    'classes/timetable?institution=i1&class=c11&section=s1',
  ],
  fees: ['fees', 'fees?class=c11', 'fees/new?institution=i1&class=c11', 'fees/edit?institution=i1&id=fs1'],
  // A list of their own, so that no list takes longer than a test may.
  exams: [
    'exams',
    'exams/datesheet?institution=i1&year=y26&exam=x2',
    'exams/results?institution=i1&year=y26&exam=x2&section=s1',
    'marks-verify',
    // An Owner's view of a sheet to verify, and of a locked one.
    'exam-schedule/marks?institution=i1&year=y26&exam=x2&paper=pp1',
    'exam-schedule/marks?institution=i1&exam=x2&paper=pp2',
  ],
  students: [
    'students',
    // The longest class and section chosen, in the lists and in the chips that say what is applied.
    'students?class=c11&section=s1',
    'students/view/?id=st1',
    'students/attendance/?id=st1&month=2026-10',
    'students/results/?id=st1',
    'students/fees/?id=st1',
    'students/new?institution=i1',
    'students/import?institution=i1',
    'students/edit/?id=st1',
  ],
  staff: [
    'staff',
    'staff/view/?id=m1',
    'staff/new?institution=i1',
    'staff/import?institution=i1',
    'staff/edit/?id=m1',
  ],
  classroom: [
    'my-students',
    'my-students/view/?id=st1',
    'my-students/attendance/?id=st1&month=2026-10',
    'my-students/results/?id=st1',
    'my-students/fees/?id=st1',
    'my-details',
    'timetable',
    'exam-schedule',
    // A sheet that can still be changed, and a Locked one with who verified it.
    'exam-schedule/marks?institution=i1&exam=x2&paper=pp1',
    'exam-schedule/marks?institution=i1&exam=x2&paper=pp2',
  ],
  daily: [
    'attendance',
    'diary?section=s1',
    'events?month=2027-01',
    'events/view/?id=e1',
    'events/view/?id=e2',
    'events/add',
    'events/edit/?id=e1',
    'events/edit/?id=e2',
  ],
  own: [
    'notes',
    'notes/view/?id=n1',
    'notes/add',
    'notes/edit/?id=n1',
    'checklists',
    'checklists/view/?id=k1',
    'checklists/add',
  ],
};

// 640 by 360 is also what a 1280 px laptop shows at 200% zoom, and a phone on its side.
for (const [width, height] of [
  [320, 800],
  [390, 800],
  [640, 360],
  [768, 800],
  [1024, 800],
  [1280, 800],
] as const) {
  test(`sign-in fits a ${width} by ${height} screen in all four languages`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/login/');
    for (const language of ['en', 'hi', 'kn', 'te']) {
      await page.getByRole('combobox').selectOption(language);
      await expect(page.locator('html')).toHaveAttribute('lang', language);
      expect(await overflow(page), `sign-in ${language} at ${width}`).toBeLessThanOrEqual(0);
    }

    // The code step, with a refused code: six boxes and an error inside the card.
    await mockApi(page, 'auth/otp', () => envelope({ resendAfterSeconds: 60, expiresInSeconds: 600 }), 202);
    await mockApi(
      page,
      'auth/otp/verify',
      () => failure(401, 'OTP_INVALID', { data: { attemptsLeft: 4 } }),
      401,
    );
    await page.getByRole('combobox').selectOption('en');
    await page.getByLabel('Email address').fill('priya@school.test');
    await pressSendCode(page);
    await page.getByLabel('Digit 1 of 6').pressSequentially('111111');
    await expect(page.locator('#otp-error')).toBeVisible();
    for (const language of ['en', 'hi', 'kn', 'te']) {
      await page.getByRole('combobox').selectOption(language);
      await expect(page.locator('html')).toHaveAttribute('lang', language);
      expect(await overflow(page), `code step ${language} at ${width}`).toBeLessThanOrEqual(0);
      expect(await spareBesideLastBox(page), `code boxes ${language} at ${width}`).toBeGreaterThanOrEqual(0);
    }
  });

  for (const [area, paths] of Object.entries(SCHOOL_PAGES)) {
    test(`the ${area} pages fit a ${width} by ${height} screen in all four languages`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      // An Owner sees every school page but a teacher's own. The menu below is read as theirs too.
      const account = await schoolApi(page);
      account.userType = area === 'classroom' ? 4 : 2;
      account.activeContext = area === 'classroom' ? teacher : owner;
      await page.unroute('http://localhost:3000/v1/auth/refresh');
      await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
      for (const path of paths) {
        await page.goto(path.includes('?') ? `/school/${path}` : `/school/${path}/`);
        for (const language of ['en', 'hi', 'kn', 'te']) {
          await page.getByRole('banner').getByRole('combobox').selectOption(language);
          await expect(page.locator('html')).toHaveAttribute('lang', language);
          await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toBeVisible();
          // Cards that read lists of their own are measured once they have them.
          if (path === 'staff/view/?id=m1') {
            await expect(page.getByRole('main').locator('[role="status"][aria-label]')).toHaveCount(0);
          }
          // A register is measured with its roll.
          if (path === 'attendance') {
            await expect(page.getByRole('main').getByRole('group').first()).toBeVisible();
          }
          // A class's fees are measured with their students, and the forms with their fields.
          if (path === 'fees?class=c11') {
            await expect(page.getByRole('main').getByRole('table')).toBeVisible();
          }
          if (path.startsWith('fees/')) {
            await expect(page.getByRole('main').locator('input[type="date"]').first()).toBeVisible();
          }
          // Exams and a datesheet are measured with their rows.
          if (path === 'exams' || path.startsWith('exams/datesheet')) {
            await expect(page.getByRole('main').getByRole('table')).toBeVisible();
          }
          // A teacher's papers are measured with their days, and a marks sheet with its roll.
          if (path === 'exam-schedule') {
            await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveCount(2);
          }
          if (path.startsWith('exam-schedule/marks')) {
            await expect(page.getByRole('main').getByRole('textbox')).toHaveCount(5);
          }
          // A student's results are measured with their cards.
          if (path.includes('students/results')) {
            await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveCount(2);
          }
          // Results are measured with their students.
          if (path.startsWith('exams/results')) {
            await expect(page.getByRole('main').locator('a[href*="/students/view"]')).toHaveCount(5);
          }
          // Sheets to verify are measured with their cards.
          if (path === 'marks-verify') {
            await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveCount(2);
          }
          // A student's fees are measured with their receipts; a teacher's page only says they are not theirs.
          if (path.startsWith('students/fees')) {
            await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveCount(4);
          }
          // A week is measured with its lessons.
          if (path.includes('timetable')) {
            await expect(page.getByRole('main').getByRole('listitem').first()).toBeVisible();
          }
          // Events are measured with what they say.
          if (path.startsWith('events?')) {
            await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(2);
          }
          if (path.startsWith('events/view')) {
            await expect(page.getByRole('main').locator('dd').first()).toBeVisible();
          }
          // The form of an event is measured with its fields, the holiday's classes included.
          if (path.startsWith('events/add') || path.startsWith('events/edit')) {
            await expect(page.getByRole('main').locator('input[type="date"]')).toHaveCount(2);
          }
          if (path === 'events/edit/?id=e2') {
            await expect(page.getByRole('main').locator('fieldset')).toHaveCount(2);
          }
          // Notes are measured with what they say.
          if (path === 'notes') {
            await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(2);
          }
          if (path.startsWith('notes/view')) {
            await expect(page.getByRole('main').getByRole('button')).toHaveCount(2);
          }
          if (path.startsWith('notes/edit')) {
            await expect(page.getByRole('main').getByRole('textbox')).toHaveCount(2);
          }
          // Checklists are measured with what they say.
          if (path === 'checklists') {
            await expect(page.getByRole('main').getByRole('progressbar')).toBeVisible();
          }
          if (path.startsWith('checklists/view')) {
            await expect(page.getByRole('main').getByRole('checkbox')).toHaveCount(2);
          }
          if (path === 'checklists/add') {
            await expect(page.getByRole('main').getByRole('textbox')).toHaveCount(2);
          }
          // A diary is measured with its entry.
          if (path.startsWith('diary')) {
            await expect(page.getByRole('main').getByRole('article')).toBeVisible();
          }
          // A month is measured with its days.
          if (path.includes('/attendance/?')) {
            await expect(page.getByRole('main').getByRole('listitem').getByRole('button')).toHaveCount(31);
          }
          // The list's filters are as wide as their longest choice, so measure them once the choices are read.
          if (path === 'students' || path.startsWith('students?')) {
            await expect(page.getByRole('main').locator('option[value="s1"]')).toBeAttached();
          }
          expect(await overflow(page), `${path} ${language} at ${width}`).toBeLessThanOrEqual(0);
          expect(await cutTables(page), `${path} ${language} at ${width}`).toBe(0);
          expect(await buttonsPastCards(page), `${path} ${language} at ${width}`).toEqual([]);
        }
      }
      if (area === 'account' && width < 1024) {
        await page.getByRole('banner').getByRole('button').first().click();
        await expect(page.getByRole('dialog').getByRole('link')).toHaveCount(20);
        expect(await axeViolations(page)).toEqual([]);
      }
    });
  }
}

const TEACHER_HOME = {
  greeting,
  banners: [],
  upcomingEvents,
  todayTimetable: [
    {
      periodNo: 1,
      label: null,
      startTime: '09:00',
      endTime: '09:45',
      isBreak: false,
      subject: { name: 'Environmental Science' },
      teacher: { displayName: 'Priya Sharma' },
      sectionName: 'Vivekananda',
      className: '10 (English Medium)',
    },
  ],
  diaryDue: 1,
  attendanceCard: {
    section: { name: 'Vivekananda', className: '10 (English Medium)' },
    isHoliday: false,
    holidayTitle: null,
    rosterCount: 40,
    presentCount: 37,
    isSubmitted: true,
  },
  recentDiaryEntries: [],
  recentResults: [],
};

for (const width of [320, 390]) {
  test(`a teacher’s Home fits a ${width} px phone with a long class name and a period on now`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    // 09:15 in India, during the first period.
    await page.clock.setFixedTime(new Date('2026-12-28T03:45:00Z'));
    const account = await schoolApi(page);
    account.userType = 4;
    account.activeContext = teacher;
    // A section's name of 30 letters with nowhere to break them, on the My class card.
    const card = TEACHER_HOME.attendanceCard;
    await mockApi(page, 'home?*', () =>
      envelope({
        ...TEACHER_HOME,
        attendanceCard: { ...card, section: { ...card.section, name: 'W'.repeat(30) } },
      }),
    );
    await page.unroute('http://localhost:3000/v1/auth/refresh');
    await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
    await page.goto('/school/home/');
    const period = page.locator('[aria-current="time"]');
    for (const language of ['en', 'hi', 'kn', 'te']) {
      await page.getByRole('banner').getByRole('combobox').selectOption(language);
      await expect(page.locator('html')).toHaveAttribute('lang', language);
      expect(await overflow(page), `${language} at ${width}`).toBeLessThanOrEqual(0);
      // The subject has the width of the period, not what the time and "Now" leave of it.
      const whole = (await period.boundingBox())!.width;
      const subject = (await period.getByText('Environmental Science').boundingBox())!.width;
      expect(subject, `${language} at ${width}`).toBeGreaterThan(whole * 0.85);
    }
  });
}

test('an Admin opens an Institution from the list and adds its logo', async ({ page }) => {
  const logoUrl = 'https://cdn.test/public/s1/i1/2/f9';
  const calls: string[] = [];
  let current = institution;
  let ticket: unknown;
  let set: unknown;
  const account = await schoolApi(page);
  account.userType = 3;
  account.activeContext = admin;
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  await mockApi(page, 'institutions/i1', () => envelope(current));
  await mockApi(page, 'files/uploads', (route) => {
    calls.push('FIL-01');
    ticket = route.request().postDataJSON();
    return envelope({
      fileId: 'f9',
      upload: {
        url: 'https://acct.r2.cloudflarestorage.com/upload/f9',
        method: 'PUT',
        fields: {},
        headers: { 'Content-Type': 'image/png' },
      },
    });
  });
  await page.route('https://acct.r2.cloudflarestorage.com/upload/f9', (route) => {
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': '*',
      'Access-Control-Allow-Methods': 'PUT',
    };
    if (route.request().method() === 'PUT') calls.push('store');
    return route.fulfill({ status: route.request().method() === 'OPTIONS' ? 204 : 200, headers: cors });
  });
  await mockApi(page, 'files/f9/confirm', () => {
    calls.push('FIL-02');
    return envelope({ id: 'f9', url: logoUrl });
  });
  await mockApi(page, 'institutions/i1/logo', (route) => {
    calls.push('INS-11');
    set = route.request().postDataJSON();
    current = { ...institution, logoFileId: 'f9', logoUrl };
    return envelope(current);
  });
  await page.route('https://cdn.test/**', (route) =>
    route.fulfill({ status: 200, contentType: 'image/png', body: PNG }),
  );

  await page.goto('/school/institutions/');
  await expect(page).toHaveTitle('Institutions · Bravynix ERP');
  await expect(page.getByRole('table', { name: 'Institutions' })).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);

  await page.getByRole('cell', { name: /Higher Primary/ }).click();
  await expect(page).toHaveURL(/\/school\/institutions\/view\/\?id=i1$/);
  await expect(page.getByRole('heading', { level: 1, name: institution.name })).toBeVisible();
  await expect(page).toHaveTitle('Institution · Bravynix ERP');
  expect(await axeViolations(page)).toEqual([]);

  await page
    .getByLabel(`Logo of ${institution.name}`)
    .and(page.locator('input'))
    .setInputFiles({ name: 'crest.png', mimeType: 'image/png', buffer: PNG });

  await expect(page.getByRole('button', { name: 'Change logo' })).toBeVisible();
  await expect(page.locator(`img[src="${logoUrl}"]`)).toBeVisible();
  expect(calls).toEqual(['FIL-01', 'store', 'FIL-02', 'INS-11']);
  expect(ticket).toEqual({
    purpose: 2,
    institutionId: 'i1',
    contentType: 'image/png',
    sizeBytes: PNG.length,
    fileName: 'crest.png',
  });
  expect(set).toEqual({ logoFileId: 'f9' });
  expect(await axeViolations(page)).toEqual([]);

  await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link').click();
  await expect(page).toHaveURL(/\/school\/institutions\/$/);
});

test('an Owner adds an Institution, edits it and deactivates it from the menu', async ({ page }) => {
  const account = await schoolApi(page);
  account.userType = 2;
  account.activeContext = owner;
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  const sent: { method: string; body: unknown }[] = [];
  let current = institution;
  await mockApi(page, 'institutions', (route) => {
    const request = route.request();
    if (request.method() !== 'POST') return envelope([current]);
    sent.push({ method: 'POST', body: request.postDataJSON() });
    return envelope(current);
  });
  await mockApi(page, 'institutions/i1', (route) => {
    const request = route.request();
    if (request.method() === 'GET') return envelope(current);
    sent.push({ method: request.method(), body: request.postDataJSON() });
    if (request.method() === 'PATCH') current = { ...current, version: 2, name: 'Sri Vidya School' };
    return envelope(request.method() === 'PATCH' ? current : null);
  });

  await page.goto('/school/home/');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Institutions' }).click();
  await page.getByRole('link', { name: 'Add Institution' }).click();
  await expect(page).toHaveTitle('Add Institution · Bravynix ERP');
  await page.getByRole('textbox', { name: /^Name/ }).fill('Sri Vidya Play Home');
  await page.getByRole('textbox', { name: /^Code/ }).fill('SVPH');
  await page.getByRole('textbox', { name: /^Address line 1/ }).fill('1 Temple Road');
  await page.getByRole('combobox', { name: 'State' }).selectOption('Karnataka');
  await page.getByRole('combobox', { name: 'City' }).selectOption('Bengaluru Urban');
  await page.getByRole('checkbox', { name: 'Primary' }).check();
  expect(await axeViolations(page)).toEqual([]);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page).toHaveURL(/\/school\/institutions\/$/);
  await expect(page.getByText('Institution saved')).toBeVisible();

  await page.getByRole('cell', { name: /Higher Primary/ }).click();
  await page.getByRole('link', { name: 'Edit' }).click();
  await expect(page).toHaveTitle('Edit Institution · Bravynix ERP');
  await page.getByRole('textbox', { name: /^Name/ }).fill('Sri Vidya School');
  expect(await axeViolations(page)).toEqual([]);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Sri Vidya School' })).toBeVisible();

  await page.getByRole('button', { name: 'Deactivate Institution' }).click();
  const dialog = page.getByRole('dialog', { name: 'Deactivate Sri Vidya School?' });
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  expect(await axeViolations(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Deactivate Institution' }).click();
  await expect(page).toHaveURL(/\/school\/institutions\/$/);
  await expect(page.getByText('Institution deactivated')).toBeVisible();

  expect(sent).toEqual([
    {
      method: 'POST',
      body: {
        name: 'Sri Vidya Play Home',
        code: 'SVPH',
        classesOffered: ['cat1'],
        address: { line1: '1 Temple Road', countryId: 'in', stateId: 'ka', cityId: 'blr' },
      },
    },
    { method: 'PATCH', body: expect.objectContaining({ version: 1, name: 'Sri Vidya School' }) },
    { method: 'DELETE', body: null },
  ]);
});

test('an Admin adds an academic year, makes it current and deactivates the old one', async ({ page }) => {
  const account = await schoolApi(page);
  account.userType = 3;
  account.activeContext = admin;
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  const sent: { url: string; method: string; body: unknown }[] = [];
  let years = [YEARS[1]!];
  const record = (request: Request) =>
    sent.push({
      url: new URL(request.url()).pathname,
      method: request.method(),
      body: request.postDataJSON(),
    });
  await mockApi(page, 'academic-years?*', () => envelope(years));
  await mockApi(page, 'academic-years', (route) => {
    record(route.request());
    years = [YEARS[0]!, ...years];
    return envelope(YEARS[0]);
  });
  await mockApi(page, 'academic-years/y27/make-current', (route) => {
    record(route.request());
    years = years.map((year) => ({ ...year, isCurrent: year.id === 'y27' }));
    return envelope(years[0]);
  });
  await mockApi(page, 'academic-years/y26', (route) => {
    record(route.request());
    years = years.filter((year) => year.id !== 'y26');
    return envelope(null);
  });

  await page.goto('/school/home/');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Academic years' }).click();
  await expect(page).toHaveTitle('Academic years · Bravynix ERP');
  await expect(page.getByRole('table', { name: 'Academic years' })).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);

  await page.getByRole('button', { name: 'Add academic year' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: /^Name/ }).fill('2027-2028 (provisional)');
  await dialog.getByLabel(/^Starts on/).fill('2027-06-01');
  await dialog.getByLabel(/^Ends on/).fill('2028-04-30');
  expect(await axeViolations(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Academic year saved')).toBeVisible();

  await page.getByRole('button', { name: 'Make current' }).click();
  await expect(page.getByText('2027-2028 (provisional) is now the current year')).toBeVisible();

  await page.getByRole('button', { name: 'Deactivate' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Deactivate' }).click();
  await expect(page.getByText('Academic year deactivated')).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);

  expect(sent).toEqual([
    {
      url: '/v1/academic-years',
      method: 'POST',
      body: {
        institutionId: 'i1',
        name: '2027-2028 (provisional)',
        startDate: '2027-06-01',
        endDate: '2028-04-30',
      },
    },
    { url: '/v1/academic-years/y27/make-current', method: 'POST', body: { version: 1 } },
    { url: '/v1/academic-years/y26', method: 'DELETE', body: null },
  ]);
});

test('an Admin adds a period, changes its times and deactivates it', async ({ page }) => {
  const account = await schoolApi(page);
  account.userType = 3;
  account.activeContext = admin;
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  const sent: { url: string; method: string; body: unknown }[] = [];
  let periods: typeof PERIODS = [];
  const record = (request: Request) =>
    sent.push({
      url: new URL(request.url()).pathname,
      method: request.method(),
      body: request.postDataJSON(),
    });
  await mockApi(page, 'timetable/time-slots?*', () => envelope(periods));
  await mockApi(page, 'timetable/time-slots', (route) => {
    record(route.request());
    periods = [PERIODS[0]!];
    return envelope(PERIODS[0]);
  });
  await mockApi(page, 'timetable/time-slots/p1', (route) => {
    record(route.request());
    periods = route.request().method() === 'DELETE' ? [] : [{ ...PERIODS[0]!, endTime: '10:30', version: 3 }];
    return envelope(periods[0] ?? null);
  });

  await page.goto('/school/home/');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Period timings' }).click();
  await expect(page).toHaveTitle('Period timings · Bravynix ERP');
  await expect(page.getByText('No periods yet')).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);

  await page.getByRole('button', { name: 'Add period' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog.getByText('This field is required.')).toHaveCount(3);
  await dialog.getByRole('textbox', { name: /^Period number/ }).fill('1');
  await dialog.getByLabel(/^Starts at/).fill('09:40');
  await dialog.getByLabel(/^Ends at/).fill('10:20');
  expect(await axeViolations(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Period saved')).toBeVisible();

  await page.getByRole('button', { name: 'Edit' }).click();
  await dialog.getByLabel(/^Ends at/).fill('10:30');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('cell', { name: '09:40 to 10:30' })).toBeVisible();

  await page.getByRole('button', { name: 'Deactivate' }).click();
  await dialog.getByRole('button', { name: 'Deactivate' }).click();
  await expect(page.getByText('Period deactivated')).toBeVisible();

  expect(sent).toEqual([
    {
      url: '/v1/timetable/time-slots',
      method: 'POST',
      body: { institutionId: 'i1', periodNo: 1, startTime: '09:40', endTime: '10:20', isBreak: false },
    },
    {
      url: '/v1/timetable/time-slots/p1',
      method: 'PATCH',
      body: { version: 2, startTime: '09:40', endTime: '10:30', label: null },
    },
    { url: '/v1/timetable/time-slots/p1', method: 'DELETE', body: null },
  ]);
});

test('an Admin adds a subject, gives it a code and deactivates it', async ({ page }) => {
  const account = await schoolApi(page);
  account.userType = 3;
  account.activeContext = admin;
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  const sent: { url: string; method: string; body: unknown }[] = [];
  let subjects: (typeof SUBJECTS)[number][] = [];
  const record = (request: Request) =>
    sent.push({
      url: new URL(request.url()).pathname,
      method: request.method(),
      body: request.postDataJSON(),
    });
  const art = { id: 'a', name: 'Art', code: null, version: 1 };
  await mockApi(page, 'subjects', (route) => {
    if (route.request().method() === 'GET') return envelope(subjects);
    record(route.request());
    subjects = [art];
    return envelope(art);
  });
  await mockApi(page, 'subjects/a', (route) => {
    record(route.request());
    subjects = route.request().method() === 'DELETE' ? [] : [{ ...art, code: 'ART', version: 2 }];
    return envelope(subjects[0] ?? null);
  });

  await page.goto('/school/home/');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Subjects' }).click();
  await expect(page).toHaveTitle('Subjects · Bravynix ERP');
  await expect(page.getByText('No subjects yet')).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);

  await page.getByRole('button', { name: 'Add subject' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: /^Name/ }).fill('Art');
  expect(await axeViolations(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Subject saved')).toBeVisible();

  await page.getByRole('button', { name: 'Edit' }).click();
  await dialog.getByRole('textbox', { name: /^Code/ }).fill('ART');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('cell', { name: 'ART', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Deactivate' }).click();
  await dialog.getByRole('button', { name: 'Deactivate' }).click();
  await expect(page.getByText('Art deactivated')).toBeVisible();
  // The row has gone with its button: the keyboard is on the page's one button.
  await expect(page.getByRole('button', { name: 'Add subject' })).toBeFocused();

  expect(sent).toEqual([
    { url: '/v1/subjects', method: 'POST', body: { name: 'Art' } },
    { url: '/v1/subjects/a', method: 'PATCH', body: { version: 1, name: 'Art', code: 'ART' } },
    { url: '/v1/subjects/a', method: 'DELETE', body: null },
  ]);
});

test('an Admin adds a grade band after being told what is wrong, and deactivates it', async ({ page }) => {
  const account = await schoolApi(page);
  account.userType = 3;
  account.activeContext = admin;
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  const sent: { url: string; method: string; body: unknown }[] = [];
  let bands: typeof BANDS = [];
  const record = (request: Request) =>
    sent.push({
      url: new URL(request.url()).pathname,
      method: request.method(),
      body: request.postDataJSON(),
    });
  await mockApi(page, 'grade-bands?*', () => envelope(bands));
  await mockApi(page, 'grade-bands', (route) => {
    record(route.request());
    bands = [BANDS[0]!];
    return envelope(BANDS[0]);
  });
  await mockApi(page, 'grade-bands/a1', (route) => {
    record(route.request());
    bands = [];
    return envelope(null);
  });

  await page.goto('/school/home/');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Grade bands' }).click();
  await expect(page).toHaveTitle('Grade bands · Bravynix ERP');
  await expect(page.getByText('No grade bands yet')).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);

  await page.getByRole('button', { name: 'Add grade band' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: /^Grade(?! point)/ }).fill('A1');
  await dialog.getByRole('textbox', { name: /^Lowest percentage/ }).fill('91');
  await dialog.getByRole('textbox', { name: /^Highest percentage/ }).fill('90');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog.getByText('Enter a percentage from 0 to 100, not below the lowest.')).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);
  await dialog.getByRole('textbox', { name: /^Highest percentage/ }).fill('100');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Grade band saved')).toBeVisible();
  await expect(page.getByRole('cell', { name: '91% to 100% Grade point 10' })).toBeVisible();

  await page.getByRole('button', { name: 'Deactivate' }).click();
  await dialog.getByRole('button', { name: 'Deactivate' }).click();
  await expect(page.getByText('Grade band deactivated')).toBeVisible();

  expect(sent).toEqual([
    {
      url: '/v1/grade-bands',
      method: 'POST',
      body: { institutionId: 'i1', name: 'A1', minPercentage: 91, maxPercentage: 100 },
    },
    { url: '/v1/grade-bands/a1', method: 'DELETE', body: null },
  ]);
});

test('an Admin adds an exam, renames it and deactivates it', async ({ page }) => {
  // What a phone on its side shows: the dialog has to scroll.
  await page.setViewportSize({ width: 640, height: 360 });
  const account = await schoolApi(page);
  account.userType = 3;
  account.activeContext = admin;
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  const sent: { url: string; method: string; body: unknown }[] = [];
  let exams: typeof EXAMS = [];
  const record = (request: Request) =>
    sent.push({
      url: new URL(request.url()).pathname,
      method: request.method(),
      body: request.postDataJSON(),
    });
  await mockApi(page, 'exams?*', () => envelope(exams));
  await mockApi(page, 'exams', (route) => {
    record(route.request());
    exams = [EXAMS[1]!];
    return envelope(EXAMS[1]);
  });
  await mockApi(page, 'exams/x2', (route) => {
    record(route.request());
    exams = route.request().method() === 'DELETE' ? [] : [{ ...EXAMS[1]!, name: 'Unit test one' }];
    return envelope(exams[0] ?? null);
  });

  await page.goto('/school/exams/');
  await expect(page).toHaveTitle('Exams · Bravynix ERP');
  await expect(page.getByText('No exams yet')).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Academic year' })).toHaveValue('y26');
  expect(await axeViolations(page)).toEqual([]);

  await page.getByRole('button', { name: 'Add exam' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('textbox', { name: /^Exam name/ })).toBeFocused();
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog.getByText('This field is required.')).toHaveCount(4);
  await expect(dialog.getByRole('textbox', { name: /^Exam name/ })).toBeFocused();
  expect(await axeViolations(page)).toEqual([]);
  await page.keyboard.type('Unit test 1');
  await dialog.getByRole('combobox', { name: /^Kind of exam/ }).selectOption('1');
  await dialog.getByLabel(/^First day/).fill('2026-07-20');
  await dialog.getByLabel(/^Last day/).fill('2026-07-22');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Exam saved')).toBeVisible();
  await expect(page.getByRole('cell', { name: '20-07-2026 to 22-07-2026' })).toBeVisible();

  await page.getByRole('button', { name: 'Edit' }).click();
  await dialog.getByRole('textbox', { name: /^Exam name/ }).fill('Unit test one');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('cell', { name: 'Unit test one' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Edit' })).toBeFocused();

  await page.getByRole('button', { name: 'Deactivate' }).click();
  await dialog.getByRole('button', { name: 'Deactivate' }).click();
  await expect(page.getByText('Exam deactivated')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add exam' })).toBeFocused();

  expect(sent).toEqual([
    {
      url: '/v1/exams',
      method: 'POST',
      body: {
        institutionId: 'i1',
        academicYearId: 'y26',
        name: 'Unit test 1',
        examType: 1,
        startDate: '2026-07-20',
        endDate: '2026-07-22',
      },
    },
    {
      url: '/v1/exams/x2',
      method: 'PATCH',
      body: {
        version: 1,
        name: 'Unit test one',
        examType: 1,
        startDate: '2026-07-20',
        endDate: '2026-07-22',
      },
    },
    { url: '/v1/exams/x2', method: 'DELETE', body: null },
  ]);
});

test('an Admin makes a datesheet and publishes it', async ({ page }) => {
  // What a phone on its side shows: the dialog has to scroll.
  await page.setViewportSize({ width: 640, height: 360 });
  const account = await schoolApi(page);
  account.userType = 3;
  account.activeContext = admin;
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  const sent: { url: string; method: string; body: unknown }[] = [];
  let exam: (typeof EXAMS)[number] = EXAMS[1]!;
  let papers: Record<string, unknown>[] = [];
  const record = (request: Request) =>
    sent.push({
      url: new URL(request.url()).pathname,
      method: request.method(),
      body: request.postDataJSON(),
    });
  await mockApi(page, 'exams?*', () => envelope([exam]));
  await mockApi(page, 'exams/x2/papers', (route) => {
    if (route.request().method() === 'GET') return envelope(papers);
    record(route.request());
    papers = [PAPERS[1]!];
    return envelope(PAPERS[1]);
  });
  await mockApi(page, 'exam-papers/pp2', (route) => {
    record(route.request());
    papers = route.request().method() === 'DELETE' ? [] : [{ ...PAPERS[1]!, roomName: 'Art room' }];
    return envelope(papers[0] ?? null);
  });
  await mockApi(page, 'exams/x2/datesheet/publish', (route) => {
    record(route.request());
    exam = { ...exam, datesheetPublishedAt: '2026-07-01T04:30:00.000Z' };
    return envelope(exam);
  });

  await page.goto('/school/exams/');
  await page.getByRole('link', { name: 'Datesheet' }).click();
  await expect(page).toHaveTitle('Datesheet · Bravynix ERP');
  await expect(page.getByText('No papers yet')).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);

  await page.getByRole('button', { name: 'Add paper' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('combobox', { name: /^Section/ })).toBeFocused();
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(dialog.getByText('This field is required.')).toHaveCount(5);
  expect(await axeViolations(page)).toEqual([]);
  await dialog.getByRole('combobox', { name: /^Section/ }).selectOption('s6');
  await dialog.getByRole('combobox', { name: /^Subject(?! teacher)/ }).selectOption('d');
  await dialog.getByLabel(/^Day/).fill('2026-07-21');
  await dialog.getByLabel(/^Starts/).fill('10:00');
  await dialog.getByLabel(/^Ends/).fill('11:00');
  await dialog.getByRole('textbox', { name: /^Maximum marks/ }).fill('50');
  await dialog.getByRole('textbox', { name: /^Passing marks/ }).fill('18');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Paper saved')).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Tuesday, 21-07-2026' })).toBeVisible();

  await page.getByRole('button', { name: 'Edit' }).click();
  // Which paper it is stays in sight, and the keyboard is on the first field that can be changed.
  await expect(dialog.getByText('Drawing')).toBeVisible();
  await expect(dialog.getByLabel(/^Day/)).toBeFocused();
  expect(await axeViolations(page)).toEqual([]);
  await dialog.getByRole('textbox', { name: /^Room/ }).fill('Art room');
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Room: Art room')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Edit' })).toBeFocused();

  await page.getByRole('button', { name: 'Publish datesheet' }).click();
  expect(await axeViolations(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Publish datesheet' }).click();
  await expect(page.getByRole('button', { name: 'Publish datesheet' })).toHaveCount(0);
  await expect(page.locator('body')).not.toBeFocused();

  await page.getByRole('button', { name: 'Remove' }).click();
  await dialog.getByRole('button', { name: 'Remove' }).click();
  await expect(page.getByText('No papers yet')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add paper' })).toBeFocused();

  const details = {
    examDate: '2026-07-21',
    startTime: '10:00',
    endTime: '11:00',
    maxMarks: 50,
    passingMarks: 18,
    roomName: null,
    subjectTeacherStaffMemberId: null,
    invigilatorStaffMemberId: null,
  };
  expect(sent).toEqual([
    { url: '/v1/exams/x2/papers', method: 'POST', body: { sectionId: 's6', subjectId: 'd', ...details } },
    { url: '/v1/exam-papers/pp2', method: 'PATCH', body: { version: 2, ...details, roomName: 'Art room' } },
    { url: '/v1/exams/x2/datesheet/publish', method: 'POST', body: null },
    { url: '/v1/exam-papers/pp2', method: 'DELETE', body: null },
  ]);
});

test('on a 320 px phone the word Absent stays whole in every language', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const account = await schoolApi(page);
  account.userType = 4;
  account.activeContext = teacher;
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  await page.goto('/school/exam-schedule/marks/?institution=i1&exam=x2&paper=pp1');
  // The label of the first tick: one line of it is under 30 px high.
  const word = page.getByRole('main').locator('input[type="checkbox"] ~ div label').first();
  for (const language of ['en', 'hi', 'kn', 'te']) {
    await page.getByRole('banner').getByRole('combobox').selectOption(language);
    await expect(page.locator('html')).toHaveAttribute('lang', language);
    expect((await word.boundingBox())!.height, language).toBeLessThan(30);
    expect(await overflow(page), language).toBeLessThanOrEqual(0);
  }
});

test('a teacher enters the marks of a paper with the keyboard and submits them', async ({ page }) => {
  const account = await schoolApi(page);
  account.userType = 4;
  account.activeContext = teacher;
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  let held: ReturnType<typeof marksSheet> | object = { ...marksSheet('pp1', 1), sheet: null, lines: [] };
  const sent: { url: string; method: string; body: unknown }[] = [];
  const record = (route: Route) =>
    sent.push({
      url: new URL(route.request().url()).pathname,
      method: route.request().method(),
      body: route.request().postDataJSON() as unknown,
    });
  await page.unroute('http://localhost:3000/v1/exam-papers/pp1/marks-sheet');
  await mockApi(page, 'exam-papers/pp1/marks-sheet', (route) => {
    if (route.request().method() === 'PUT') {
      record(route);
      const { lines } = route.request().postDataJSON() as { lines: object[] };
      held = { ...marksSheet('pp1', 1), lines };
    }
    return envelope(held);
  });
  await mockApi(page, 'marks-sheets/ms-pp1/submit', (route) => {
    if (route.request().method() === 'POST') {
      record(route);
      held = { ...marksSheet('pp1', 2), lines: (held as { lines: object[] }).lines };
    }
    return envelope(held);
  });

  await page.goto('/school/home/');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Exams' }).click();
  const main = page.getByRole('main');
  await main.getByRole('link', { name: 'Enter marks' }).click();
  await expect(main.getByText('Not started')).toBeVisible();

  const boxes = main.getByRole('textbox', { name: 'Marks' });
  await boxes.first().focus();
  await page.keyboard.type('912.5');
  await page.keyboard.press('Enter');
  await page.keyboard.type('800');
  // Tab to this student's Absent, then on past the next name to their box.
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Space');
  await expect(boxes.nth(2)).toBeDisabled();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(boxes.nth(3)).toBeFocused();
  await page.keyboard.type('700');
  await page.keyboard.press('Enter');
  await page.keyboard.type('650');
  // Past the last box is the save: a press too many does not submit.
  await page.keyboard.press('Enter');
  await expect(main.getByRole('button', { name: 'Save draft' })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(main.getByRole('button', { name: 'Submit' })).toBeFocused();
  await page.keyboard.press('Enter');

  await expect(main.getByText('Submitted', { exact: true })).toBeVisible();
  await expect(main.getByRole('button', { name: 'Save changes' })).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);
  const marked = (id: string, marks: number | null) => ({
    studentEnrolmentId: id,
    isAbsent: marks === null,
    obtainedMarks: marks,
    remarks: null,
  });
  expect(sent).toEqual([
    {
      url: '/v1/exam-papers/pp1/marks-sheet',
      method: 'PUT',
      body: {
        lines: [
          marked('e1', 912.5),
          marked('e2', 800),
          marked('e3', null),
          marked('e4', 700),
          marked('e5', 650),
        ],
      },
    },
    { url: '/v1/marks-sheets/ms-pp1/submit', method: 'POST', body: { version: 2 } },
  ]);
});

test('an Admin corrects a student’s marks, publishes a result and withdraws it', async ({ page }) => {
  // What a phone on its side shows: the dialogs have to fit.
  await page.setViewportSize({ width: 640, height: 360 });
  const account = await schoolApi(page);
  account.userType = 3;
  account.activeContext = admin;
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  const sent: { url: string; method: string; body: unknown }[] = [];
  const record = (route: Route) =>
    sent.push({
      url: new URL(route.request().url()).pathname,
      method: route.request().method(),
      body: route.request().postDataJSON(),
    });
  let preview: object = { ...PREVIEW, blockers: [] };
  await page.unroute('http://localhost:3000/v1/exams/x2/results/preview?*');
  await mockApi(page, 'exams/x2/results/preview?*', () => envelope(preview));
  await mockApi(page, 'exams/x2/students/st1/marks', (route) => {
    record(route);
    return envelope({});
  });
  await mockApi(page, 'exams/x2/publications', (route) => {
    record(route);
    preview = { ...PREVIEW, publication: { id: 'pub1', publishedAt: '2026-08-01T04:30:00.000Z' } };
    return envelope({});
  });
  await mockApi(page, 'result-publications/pub1/withdraw', (route) => {
    record(route);
    preview = { ...PREVIEW, blockers: [] };
    return envelope({});
  });

  await page.goto('/school/exams/');
  const main = page.getByRole('main');
  await main
    .getByRole('row')
    .filter({ hasText: 'Unit test 1' })
    .getByRole('link', { name: 'Results' })
    .click();
  await expect(main.getByText('Choose a section').first()).toBeVisible();
  await main.getByRole('combobox', { name: 'Section' }).selectOption('s1');
  await expect(main.getByText('1 of 2 students passed')).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);

  const asha = main.getByRole('listitem').filter({ hasText: 'Asha Rao' });
  await asha.getByRole('button', { name: 'Edit marks' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Marks' }).nth(1).fill('12.5');
  expect(await dialogOverflow(dialog)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Save marks' }).click();
  await expect(page.getByText('Marks saved')).toBeVisible();
  await expect(asha.getByRole('button', { name: 'Edit marks' })).toBeFocused();

  await main.getByRole('button', { name: 'Publish result' }).click();
  await dialog.getByRole('button', { name: 'Publish result' }).click();
  await expect(page.getByText('Result published')).toBeVisible();
  await expect(page.locator('body')).not.toBeFocused();

  await main.getByRole('button', { name: 'Withdraw result' }).click();
  await dialog.getByRole('textbox').fill('A mark was wrong');
  expect(await axeViolations(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Withdraw result' }).click();
  await expect(page.getByText('Result withdrawn')).toBeVisible();
  await expect(page.locator('body')).not.toBeFocused();

  expect(sent).toEqual([
    {
      url: '/v1/exams/x2/students/st1/marks',
      method: 'PUT',
      body: { marks: [{ examPaperId: 'pp2', isAbsent: false, obtainedMarks: 12.5 }] },
    },
    { url: '/v1/exams/x2/publications', method: 'POST', body: { sectionId: 's1' } },
    { url: '/v1/result-publications/pub1/withdraw', method: 'POST', body: { reason: 'A mark was wrong' } },
  ]);
});

test('an Admin opens a student’s exam results from the profile', async ({ page }) => {
  const account = await schoolApi(page);
  account.userType = 3;
  account.activeContext = admin;
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  await page.goto('/school/students/view/?id=st1');
  const main = page.getByRole('main');
  await main.getByRole('link', { name: 'Exam results' }).click();
  await expect(page).toHaveTitle('Exam results · Bravynix ERP');
  await expect(main.getByRole('heading', { level: 2 })).toHaveCount(2);
  await expect(main.getByText('Not published yet')).toBeVisible();
  await expect(main.getByRole('combobox', { name: 'Academic year' })).toHaveValue('y26');
  expect(await axeViolations(page)).toEqual([]);
});

test('an Owner verifies a submitted sheet, locks it and unlocks it', async ({ page }) => {
  // What a phone on its side shows: the dialogs and the bar of actions have to fit.
  await page.setViewportSize({ width: 640, height: 360 });
  const account = await schoolApi(page);
  account.userType = 2;
  account.activeContext = owner;
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  const sent: { url: string; body: unknown }[] = [];
  let held = marksSheet('pp1', 2);
  await page.unroute('http://localhost:3000/v1/exam-papers/pp1/marks-sheet');
  await mockApi(page, 'exam-papers/pp1/marks-sheet', () => envelope(held));
  for (const [step, status] of [
    ['lock', 3],
    ['unlock', 2],
  ] as const) {
    await mockApi(page, `marks-sheets/ms-pp1/${step}`, (route) => {
      sent.push({ url: new URL(route.request().url()).pathname, body: route.request().postDataJSON() });
      held = marksSheet('pp1', status);
      return envelope(held);
    });
  }

  await page.goto('/school/home/');
  await page.getByRole('banner').getByRole('button').first().click();
  await page.getByRole('dialog').getByRole('link', { name: 'Marks to verify' }).click();
  await expect(page).toHaveTitle('Marks to verify · Bravynix ERP');
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { level: 2 })).toHaveCount(2);
  expect(await axeViolations(page)).toEqual([]);
  // The whole card opens the sheet, not its title alone.
  await main
    .getByRole('listitem')
    .first()
    .click({ position: { x: 5, y: 5 } });

  await expect(main.getByRole('button', { name: 'Verify and lock' })).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);
  await main.getByRole('button', { name: 'Verify and lock' }).click();
  const dialog = page.getByRole('dialog');
  expect(await axeViolations(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Verify and lock' }).click();
  await expect(page.getByText('Sheet locked')).toBeVisible();
  await expect(page.locator('body')).not.toBeFocused();

  await main.getByRole('button', { name: 'Unlock sheet' }).click();
  await expect(dialog.getByRole('textbox')).toBeFocused();
  await dialog.getByRole('textbox').fill('A mark was wrong');
  expect(await axeViolations(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Unlock', exact: true }).click();
  await expect(page.getByText('Sheet unlocked')).toBeVisible();
  await expect(page.locator('body')).not.toBeFocused();

  await page
    .getByRole('navigation', { name: 'Breadcrumb' })
    .getByRole('link', { name: 'Marks to verify' })
    .click();
  await expect(page).toHaveURL(/\/school\/marks-verify\/$/);
  expect(sent).toEqual([
    { url: '/v1/marks-sheets/ms-pp1/lock', body: { version: 2 } },
    { url: '/v1/marks-sheets/ms-pp1/unlock', body: { version: 2, reason: 'A mark was wrong' } },
  ]);
});

test('an Admin adds the fees of a class, changes them after a warning and deletes them', async ({ page }) => {
  const account = await schoolApi(page);
  account.userType = 3;
  account.activeContext = admin;
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  let held: object | null = null;
  const sent: unknown[] = [];
  await mockApi(page, 'fee-structures?*', () => envelope(held));
  await mockApi(page, 'fee-structures', (route) => {
    sent.push(route.request().postDataJSON());
    held = FEE_STRUCTURE;
    return envelope(held);
  });
  await page.goto('/school/fees/?class=c11');
  await expect(page).toHaveTitle('Manage Fees · Bravynix ERP');
  await expect(page.getByRole('main').getByText('No fees structure yet')).toBeVisible();
  await page.getByRole('link', { name: 'Add Fees' }).click();

  // At the narrowest width the number of instalments stays between its minus and its plus.
  const full = page.viewportSize()!;
  await page.setViewportSize({ width: 320, height: full.height });
  const minus = (await page.getByRole('button', { name: 'Fewer instalments' }).boundingBox())!;
  const plus = (await page.getByRole('button', { name: 'More instalments' }).boundingBox())!;
  expect(plus.y).toBe(minus.y);
  await page.setViewportSize(full);
  await page.getByRole('textbox', { name: /^Category name/ }).fill('Tuition');
  await page.getByRole('textbox', { name: /^Amount/ }).fill('40000');
  await page.locator('input[type="date"]').fill('2026-07-01');
  expect(await axeViolations(page)).toEqual([]);
  await page.getByRole('button', { name: 'Save' }).click();

  await expect(page.getByRole('heading', { name: 'Fees Breakdown' })).toBeVisible();
  expect(sent).toHaveLength(1);
  expect(await axeViolations(page)).toEqual([]);

  await page.getByRole('link', { name: 'Edit', exact: true }).click();
  await expect(page.getByRole('textbox', { name: /^Category name/ }).first()).toBeVisible();
  // Students have paid under it: the first save is refused until the person says so.
  await mockApi(
    page,
    'fee-structures/fs1',
    (route) => {
      if (route.request().method() === 'PATCH') sent.push(route.request().postDataJSON());
      return route.request().method() === 'PATCH'
        ? failure(409, 'CONFIRMATION_REQUIRED', { data: { paidAccountCount: 3 } })
        : envelope(FEE_STRUCTURE);
    },
    409,
  );
  await page.getByRole('button', { name: 'Save' }).click();
  const question = page.getByRole('dialog', { name: 'Students have paid under this structure' });
  await expect(question).toBeVisible();
  await mockApi(page, 'fee-structures/fs1', (route) => {
    const method = route.request().method();
    if (method === 'PATCH') sent.push(route.request().postDataJSON());
    if (method === 'DELETE') held = null;
    return envelope(method === 'DELETE' ? null : FEE_STRUCTURE);
  });
  await question.getByRole('button', { name: 'Save anyway' }).click();
  await expect(page.getByRole('heading', { name: 'Fees Breakdown' })).toBeVisible();
  expect(sent).toHaveLength(3);
  expect(sent[2]).toMatchObject({ confirmAffectsPaidAccounts: true });

  await page.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('main').getByText('No fees structure yet')).toBeVisible();
});

test('an Admin records a payment, cancels a receipt, changes the fees and downloads a receipt', async ({
  page,
}) => {
  const account = await schoolApi(page);
  account.userType = 3;
  account.activeContext = admin;
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  await mockApi(page, 'fee-receipts/r1/download', () =>
    envelope({ url: 'http://localhost:3001/school/profile/', expiresAt: '2026-10-01T00:05:00.000Z' }),
  );

  // The one receipt stands, so that it can be cancelled.
  const standing = {
    ...FEE_ACCOUNT,
    ...envelope({
      ...FEE_ACCOUNT_DATA,
      receipts: [{ ...FEE_ACCOUNT_DATA.receipts[0]!, receiptStatus: 1, cancelReason: null }],
    }),
  };
  await mockApi(page, 'students/st1/fee-account', () => standing);
  await mockApi(page, 'students/st1/fee-account?*', () => standing);

  await page.goto('/school/students/view/?id=st1');
  await page.getByRole('link', { name: 'Fees', exact: true }).click();
  await expect(page).toHaveTitle('Fees · Bravynix ERP');
  await expect(page.getByRole('heading', { name: 'Paid receipts' })).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);

  const sent: { url: string; body: unknown; key?: string }[] = [];
  const record = (request: Request) =>
    sent.push({
      url: new URL(request.url()).pathname,
      body: request.postDataJSON(),
      key: request.headers()['idempotency-key'],
    });
  await mockApi(page, 'fee-accounts/a1/payments', (route) => {
    record(route.request());
    return envelope({ receipt: { receiptNo: 'GVS/2026-27/000002' } });
  });
  await mockApi(page, 'fee-receipts/r1/cancel', (route) => {
    record(route.request());
    return envelope({});
  });
  await page.getByRole('button', { name: 'Record payment' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: /^Amount received/ }).fill('500');
  expect(await axeViolations(page)).toEqual([]);
  const full = page.viewportSize()!;
  await page.setViewportSize({ width: 320, height: full.height });
  expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  await page.setViewportSize(full);
  await dialog.getByRole('button', { name: 'Record payment' }).click();
  await expect(page.getByText('Payment recorded. Receipt GVS/2026-27/000002.')).toBeVisible();

  await page.getByRole('button', { name: /^Cancel receipt/ }).click();
  await dialog.getByRole('textbox', { name: 'Reason' }).fill('Entered twice');
  expect(await axeViolations(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Cancel receipt' }).click();
  await expect(page.getByText(/^Receipt .+ cancelled\.$/)).toBeVisible();
  expect(sent).toEqual([
    {
      url: '/v1/fee-accounts/a1/payments',
      body: expect.objectContaining({ amount: '500.00', paymentMode: 1 }),
      key: expect.stringMatching(/.{8}/),
    },
    { url: '/v1/fee-receipts/r1/cancel', body: { reason: 'Entered twice' }, key: undefined },
  ]);

  // What an Admin changes: the additional discount, and the instalment amounts at the narrowest width.
  await mockApi(page, 'fee-accounts/a1/concession', (route) => {
    record(route.request());
    return envelope({});
  });
  await page.getByRole('button', { name: 'Modify Fees' }).click();
  await dialog.getByRole('textbox', { name: /^Additional discount/ }).fill('100');
  expect(await axeViolations(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Fees updated')).toBeVisible();
  expect(sent.at(-1)).toMatchObject({
    url: '/v1/fee-accounts/a1/concession',
    body: { version: 1, additionalConcessionAmount: '100.00' },
  });

  await page.getByRole('button', { name: 'Edit amounts' }).click();
  await page.setViewportSize({ width: 320, height: full.height });
  expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await page.setViewportSize(full);
  await dialog.getByRole('button', { name: 'Cancel' }).click();

  // The link forces a download; here it stands for a page, which the browser then goes to.
  await page.getByRole('button', { name: /^Download receipt/ }).click();
  await expect(page).toHaveURL(/\/school\/profile\//);
});

test('an Admin adds classes one at a time and several at once', async ({ page }) => {
  const account = await schoolApi(page);
  account.userType = 3;
  account.activeContext = admin;
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  await mockApi(page, 'institutions/i1', () =>
    envelope({ ...institution, classesOffered: [PRIMARY, PRE_UNIVERSITY] }),
  );
  const sent: { url: string; method: string; body: unknown }[] = [];
  let classes: typeof CLASSES = [];
  const record = (request: Request) =>
    sent.push({
      url: new URL(request.url()).pathname,
      method: request.method(),
      body: request.postDataJSON(),
    });
  await mockApi(page, 'classes?*', () => envelope(classes));
  await mockApi(page, 'classes', (route) => {
    record(route.request());
    classes = [CLASSES[1]!];
    return envelope(CLASSES[1]);
  });
  await mockApi(page, 'classes/bulk', (route) => {
    record(route.request());
    classes = CLASSES;
    return envelope(CLASSES);
  });

  await page.goto('/school/classes/');
  await expect(page).toHaveTitle('Classes · Bravynix ERP');
  await expect(page.getByText('No classes yet')).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);

  const dialog = page.getByRole('dialog');
  await page.getByRole('button', { name: 'Add class' }).click();
  await dialog.getByRole('combobox', { name: /^Class/ }).selectOption('p11');
  await dialog.getByRole('textbox', { name: /^Stream/ }).fill('PCMC');
  expect(await axeViolations(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Class saved')).toBeVisible();

  await page.getByRole('button', { name: 'Add several' }).click();
  await dialog.getByRole('checkbox', { name: 'Class 6' }).check();
  await dialog.getByRole('checkbox', { name: 'Class 7' }).check();
  expect(await axeViolations(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Add 2 classes' }).click();
  await expect(page.getByText('2 classes added')).toBeVisible();
  await expect(page.getByRole('cell', { name: '2 sections' })).toBeVisible();

  expect(sent).toEqual([
    {
      url: '/v1/classes',
      method: 'POST',
      body: { institutionId: 'i1', predefinedClassId: 'p11', streamName: 'PCMC' },
    },
    {
      url: '/v1/classes/bulk',
      method: 'POST',
      body: { institutionId: 'i1', classes: [{ predefinedClassId: 'p6' }, { predefinedClassId: 'p7' }] },
    },
  ]);
});

test('a dialog too long for the screen opens on the first box that can be ticked', async ({ page }) => {
  // What a phone on its side shows.
  await page.setViewportSize({ width: 640, height: 360 });
  const account = await schoolApi(page);
  account.userType = 3;
  account.activeContext = admin;
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  await mockApi(page, 'classes?*', () => envelope([CLASSES[0]]));

  await page.goto('/school/classes/');
  await page.getByRole('button', { name: 'Add several' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('checkbox', { name: 'Class 6' })).toBeDisabled();
  await expect(dialog.getByRole('checkbox', { name: 'Class 7' })).toBeFocused();

  // Opened again, the choices are there from the start.
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Add several' }).click();
  await expect(dialog.getByRole('checkbox', { name: 'Class 7' })).toBeFocused();
});

test('an Admin opens a class’s sections from the menu and adds one', async ({ page }) => {
  const account = await schoolApi(page);
  account.userType = 3;
  account.activeContext = admin;
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  const sent: unknown[] = [];
  let sections: typeof SECTIONS = [];
  await mockApi(page, 'classes/c6/sections', () => envelope(sections));
  await mockApi(page, 'masters/predefined-sections', () => envelope([{ id: 'pa', name: 'A' }]));
  await mockApi(page, 'sections', (route) => {
    sent.push(route.request().postDataJSON());
    sections = [{ ...SECTIONS[0]!, classId: 'c6', displayName: 'A', capacity: 40 }];
    return envelope(sections[0]);
  });

  await page.goto('/school/home/');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Classes' }).click();
  await page
    .getByRole('row', { name: /Class 6/ })
    .getByRole('link', { name: 'Sections' })
    .click();
  await expect(page).toHaveTitle('Sections · Bravynix ERP');
  await expect(page.getByText('Add the sections of Class 6, such as A and B.')).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);

  const dialog = page.getByRole('dialog');
  await page.getByRole('button', { name: 'Add section' }).click();
  await dialog.getByRole('combobox', { name: /^Section/ }).selectOption('pa');
  await dialog.getByRole('textbox', { name: /^Capacity/ }).fill('40');
  expect(await axeViolations(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Section saved')).toBeVisible();
  await expect(page.getByRole('cell', { name: '40', exact: true })).toBeVisible();
  expect(sent).toEqual([{ classId: 'c6', predefinedSectionId: 'pa', capacity: 40 }]);

  await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Classes' }).click();
  await expect(page.getByRole('table', { name: 'Classes' })).toBeVisible();
});

test('an Admin narrows the students and opens one', async ({ page }) => {
  const account = await schoolApi(page);
  account.userType = 3;
  account.activeContext = admin;
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  const asked: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.pathname === '/v1/students') asked.push(url.search);
  });

  await page.goto('/school/students/');
  await expect(page).toHaveTitle('Students · Bravynix ERP');
  const list = page.getByRole('table', { name: 'Students' });
  await expect(list.getByRole('cell', { name: 'Class 6 · SaraswathiSaraswathiSaraswathi' })).toBeVisible();
  await expect(list.locator('img')).toHaveAttribute('src', 'https://cdn.test/photo.png');
  expect(await axeViolations(page)).toEqual([]);

  await page.getByRole('combobox', { name: 'Class' }).selectOption('c6');
  await page.getByRole('searchbox', { name: 'Search name or ID' }).fill('venkat');
  await expect.poll(() => asked.at(-1)).toContain('q=venkat');
  expect(asked.at(-1)).toContain('classId=c6');
  await page.getByRole('navigation', { name: 'Pages' }).getByRole('button', { name: 'Next' }).click();
  await expect.poll(() => asked.at(-1)).toContain('page=2');

  await list.getByRole('button').first().click();
  await expect(page).toHaveTitle('Student · Bravynix ERP');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Venkatanarasimha');
  await expect(page.getByText('12 Temple Road')).toContainText('Bengaluru Urban, Karnataka, India');
  expect(await axeViolations(page)).toEqual([]);

  // Back to the list as it was left.
  await page.goBack();
  await expect(page.getByRole('searchbox')).toHaveValue('venkat');
  await expect(page.getByRole('combobox', { name: 'Class' })).toHaveValue('c6');
});

test('on a narrow phone, no mark or name hides behind the bar, also after a refusal', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const account = await schoolApi(page);
  account.userType = 3;
  account.activeContext = admin;
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  const open = { ...ROSTER, canMark: true, existingSession: null };
  await page.unroute('http://localhost:3000/v1/attendance/roster?*');
  await mockApi(page, 'attendance/roster?*', () => envelope(open));
  await mockApi(page, 'attendance/sessions', () => failure(500, 'INTERNAL_ERROR'), 500);

  await page.goto('/school/attendance/');
  const main = page.getByRole('main');
  await main.getByRole('button', { name: 'Confirm & Submit Attendance' }).click();
  await expect(main.getByRole('alert')).toBeInViewport();

  // Whatever the keyboard reaches, from the first field to the last button, is clear of the bar at the foot.
  await main.getByLabel('Class').focus();
  for (let press = 0; press < 40; press += 1) {
    await page.keyboard.press('Tab');
    const hidden = await page.evaluate(() => {
      const bar = document.querySelector('main .sticky')!;
      const focused = document.activeElement!;
      if (focused === document.body || bar.contains(focused) || !focused.closest('main')) return null;
      const box = focused.getBoundingClientRect();
      return box.bottom > bar.getBoundingClientRect().top + 1 ? focused.textContent : null;
    });
    expect(hidden).toBeNull();
  }
});

test('the marks wait while a student is looked at, and Back brings them', async ({ page }) => {
  const account = await schoolApi(page);
  account.userType = 3;
  account.activeContext = admin;
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  const open = {
    ...ROSTER,
    canMark: true,
    existingSession: null,
    students: ROSTER.students.map((student) => ({ ...student, attendanceStatus: 1 })),
  };
  await page.unroute('http://localhost:3000/v1/attendance/roster?*');
  await mockApi(page, 'attendance/roster?*', () => envelope(open));

  await page.goto('/school/attendance/');
  const main = page.getByRole('main');
  const marks = main.getByRole('group', { name: 'Asha Rao' });
  await marks.getByRole('button', { name: 'Absent' }).click();
  await main.getByRole('link', { name: 'Asha Rao' }).click();
  await expect(page).toHaveURL(/students\/view\/\?id=st1/);
  await page.goBack();

  await expect(marks.getByRole('button', { name: 'Absent' })).toHaveAttribute('aria-pressed', 'true');
  await expect(main.getByText('4 of 5 present').first()).toBeVisible();
});

/** Whether what a press in the middle of `control` reaches is that control. */
const uncovered = (control: Locator) =>
  control.evaluate((element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    return element.contains(document.elementFromPoint(x + width / 2, y + height / 2));
  });

for (const [width, height] of [
  [1280, 700],
  [320, 640],
] as const) {
  test(`at ${width} px the saved message leaves the buttons of a marks sheet to be pressed`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    const account = await schoolApi(page);
    account.userType = 4;
    account.activeContext = teacher;
    await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
    const open = { ...marksSheet('pp1', 1), sheet: null, lines: [] };
    let held: object = open;
    await page.unroute('http://localhost:3000/v1/exam-papers/pp1/marks-sheet');
    await mockApi(page, 'exam-papers/pp1/marks-sheet', (route) => {
      if (route.request().method() === 'PUT') held = marksSheet('pp1', 1);
      return envelope(held);
    });
    await page.goto('/school/exam-schedule/marks/?institution=i1&exam=x2&paper=pp1');
    const main = page.getByRole('main');
    await main.getByRole('textbox', { name: 'Marks' }).first().fill('12');
    await main.getByRole('button', { name: 'Save draft' }).click();

    const message = page.getByText('Marks saved');
    await expect(message).toBeInViewport({ ratio: 1 });
    for (const name of ['Submit', 'Save draft']) {
      // Looked at while the message is there: it leaves by itself, which would uncover anything.
      expect(await uncovered(main.getByRole('button', { name })), name).toBe(true);
    }
    await expect(message).toBeVisible();
  });
}

test('on a narrow phone, the bar that grows while marks are changed leaves the box clear', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const account = await schoolApi(page);
  account.userType = 2;
  account.activeContext = owner;
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  await page.goto('/school/exam-schedule/marks/?institution=i1&exam=x2&paper=pp1');
  // Telugu has the longest words here.
  await page.getByRole('banner').getByRole('combobox').selectOption('te');
  await expect(page.locator('html')).toHaveAttribute('lang', 'te');
  const boxes = page.getByRole('main').getByRole('textbox');
  await expect(boxes).toHaveCount(5);
  const bar = page.locator('[data-foot-bar]');
  const before = (await bar.boundingBox())!.height;

  // A box that was brought into sight just above the bar, and is then typed in.
  await boxes.nth(3).evaluate((box) => box.scrollIntoView({ block: 'end' }));
  await boxes.nth(3).focus();
  await boxes.nth(3).press('7');

  await expect.poll(async () => (await bar.boundingBox())!.height).toBeGreaterThan(before);
  await expect.poll(() => uncovered(boxes.nth(3))).toBe(true);
  // And the next one that the keyboard reaches.
  await boxes.nth(3).press('Enter');
  await expect(boxes.nth(4)).toBeFocused();
  await expect.poll(() => uncovered(boxes.nth(4))).toBe(true);
});

test('a teacher takes the register of a section, then corrects a mark', async ({ page }) => {
  const account = await schoolApi(page);
  account.userType = 4;
  account.activeContext = teacher;
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  const open = {
    ...ROSTER,
    canMark: true,
    existingSession: null,
    students: ROSTER.students.map((student) => ({ ...student, attendanceStatus: 1 })),
  };
  let held: object = open;
  await page.unroute('http://localhost:3000/v1/attendance/roster?*');
  await mockApi(page, 'attendance/roster?*', () => envelope(held));
  const sent: { path: string; key: string | undefined; body: unknown }[] = [];
  const record = (route: Route) =>
    sent.push({
      path: new URL(route.request().url()).pathname,
      key: route.request().headers()['idempotency-key'],
      body: route.request().postDataJSON(),
    });
  await mockApi(page, 'attendance/sessions', (route) => {
    if (route.request().method() === 'POST') {
      record(route);
      held = ROSTER;
    }
    return envelope({ rosterCount: 5 });
  });
  await mockApi(page, 'attendance/sessions/r1/marks', (route) => {
    if (route.request().method() === 'PATCH') record(route);
    return envelope({});
  });

  await page.goto('/school/attendance/');
  const main = page.getByRole('main');
  const marks = main.getByRole('group', { name: 'Asha Rao' });
  await marks.getByRole('button', { name: 'Absent' }).click();
  await expect(main.getByText('4 of 5 present').first()).toBeVisible();
  await main.getByRole('button', { name: 'Confirm & Submit Attendance' }).click();

  await expect(page.getByText('Attendance submitted for 5 students')).toBeVisible();
  await expect(main.getByText('Taken by')).toBeVisible();
  // The message stands above the bar, not over its button, and is looked at before it leaves by itself.
  expect(await uncovered(main.getByRole('button', { name: 'Save corrections' }))).toBe(true);
  await expect(page.getByText('Attendance submitted for 5 students')).toBeVisible();
  await marks.getByRole('button', { name: 'Late' }).click();
  await main.getByRole('button', { name: 'Save corrections' }).click();
  await expect(page.getByText('Attendance corrected')).toBeVisible();

  expect(sent).toEqual([
    {
      path: '/v1/attendance/sessions',
      key: expect.stringMatching(/^[0-9a-f-]{36}$/),
      body: {
        sectionId: 's1',
        attendanceDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        rosterCount: 5,
        exceptions: [{ studentEnrolmentId: 'e1', attendanceStatus: 2 }],
      },
    },
    {
      path: '/v1/attendance/sessions/r1/marks',
      key: undefined,
      body: { version: 2, changes: [{ studentEnrolmentId: 'e1', attendanceStatus: 3 }] },
    },
  ]);
  expect(await axeViolations(page)).toEqual([]);
});

test('an Admin reads a student’s month and goes from a day to its register', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-28T03:45:00Z'));
  const account = await schoolApi(page);
  account.userType = 3;
  account.activeContext = admin;
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));

  await page.goto('/school/students/view/?id=st1');
  const main = page.getByRole('main');
  await main.getByRole('link', { name: 'Attendance' }).click();
  await expect(main.getByRole('heading', { level: 2, name: 'December 2026' })).toBeVisible();
  for (let month = 0; month < 2; month += 1) {
    await main.getByRole('button', { name: 'Previous month' }).click();
  }
  await expect(main.getByText('81.6%')).toBeVisible();
  await expect(main.getByText('Absent: 2 days')).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);

  await main.getByRole('button', { name: '05-10-2026, Leave' }).click();
  const day = page.getByRole('dialog', { name: 'Day' });
  await expect(day.getByText('Meera Nair')).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);
  await day.getByRole('link', { name: 'Correct this register' }).click();

  await expect(page).toHaveURL(/school\/attendance\/\?institution=i1&section=s1&date=2026-10-05/);
  await expect(main.getByLabel('Date')).toHaveValue('2026-10-05');
  await expect(main.getByRole('group', { name: 'Asha Rao' })).toBeVisible();
});

test('an Admin writes a diary entry, changes it and deletes it', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-28T03:45:00Z'));
  const account = await schoolApi(page);
  account.userType = 3;
  account.activeContext = admin;
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  const subject = { id: 'sub1', name: 'Mathematics' };
  let held: (typeof DIARY_ENTRY)[] = [];
  await mockApi(page, 'diary-subjects?*', () => envelope([subject]));
  await mockApi(page, 'diary-entries?*', () => envelope(held));
  await mockApi(
    page,
    'diary-entries',
    (route) => {
      const body = route.request().postDataJSON() as { description: string };
      held = [{ ...DIARY_ENTRY, subject, description: body.description }];
      return envelope(held[0]);
    },
    201,
  );
  const changes: unknown[] = [];
  await mockApi(page, 'diary-entries/d1', (route) => {
    if (route.request().method() === 'DELETE') {
      held = [];
      return envelope({ id: 'd1', status: 0 });
    }
    changes.push(route.request().postDataJSON());
    held = [{ ...held[0]!, version: 2, description: 'Page 14' }];
    return envelope(held[0]);
  });

  await page.goto('/school/diary/');
  const main = page.getByRole('main');
  await main.getByLabel('Class').selectOption('c11');
  await main.getByLabel('Section').selectOption('s1');
  await expect(main.getByText('No diary entries')).toBeVisible();

  await main.getByRole('button', { name: 'Add entry' }).click();
  const form = page.getByRole('dialog', { name: 'Add diary entry' });
  await expect(form.getByLabel('Subject')).toBeFocused();
  await form.getByRole('button', { name: 'Cancel' }).click();
  await main.getByRole('button', { name: 'Add entry' }).click();
  await expect(form.getByLabel('Subject')).toBeFocused();
  await form.getByLabel('Subject').selectOption('sub1');
  await form.getByLabel('Description').fill('Fractions, page 12');
  expect(await axeViolations(page)).toEqual([]);
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(main.getByText('Fractions, page 12')).toBeVisible();
  await expect(main.getByRole('button', { name: 'Add entry' })).toBeFocused();
  expect(await axeViolations(page)).toEqual([]);

  await main.getByRole('button', { name: 'Edit entry: Mathematics' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit diary entry' });
  await edit.getByLabel('Description').fill('Page 14');
  await edit.getByRole('button', { name: 'Save' }).click();
  await expect(main.getByText('Page 14')).toBeVisible();
  // The version that was read, and only what was changed.
  expect(changes).toEqual([{ version: 1, description: 'Page 14' }]);

  await main.getByRole('button', { name: 'Delete entry: Mathematics' }).click();
  const confirm = page.getByRole('dialog', { name: 'Delete this entry?' });
  expect(await axeViolations(page)).toEqual([]);
  await confirm.getByRole('button', { name: 'Delete' }).click();
  await expect(main.getByText('No diary entries')).toBeVisible();
});

test('an Admin adds a lesson to a section’s week, moves it and deletes it', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-28T03:45:00Z'));
  const account = await schoolApi(page);
  account.userType = 3;
  account.activeContext = admin;
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  await mockApi(page, 'staff?*', () => ({
    ...envelope([STAFF]),
    meta: { page: 1, limit: 100, totalItems: 1, totalPages: 1 },
  }));
  let held: (typeof TIMETABLE)[number][] = [];
  const sent: unknown[] = [];
  await mockApi(page, 'timetable/entries?*', () => envelope(held));
  await mockApi(
    page,
    'timetable/entries',
    (route) => {
      sent.push(route.request().postDataJSON());
      held = [TIMETABLE[0]!];
      return envelope(held[0]);
    },
    201,
  );
  await mockApi(page, 'timetable/entries/t1', (route) => {
    if (route.request().method() === 'DELETE') {
      held = [];
      return envelope({ id: 't1', status: 0 });
    }
    sent.push(route.request().postDataJSON());
    held = [{ ...TIMETABLE[0]!, version: 2, dayOfWeek: 2 }];
    return envelope(held[0]);
  });

  await page.goto('/school/classes/sections/?institution=i1&class=c11');
  const main = page.getByRole('main');
  await main.getByRole('link', { name: 'Timetable' }).click();
  await expect(main.getByText('No timetable yet')).toBeVisible();

  await main.getByRole('button', { name: 'Add entry' }).click();
  const form = page.getByRole('dialog', { name: 'Add entry' });
  // The keyboard starts on the first field, whether its choices are read after the form opens or were read before.
  await expect(form.getByLabel('Day')).toBeFocused();
  await form.getByRole('button', { name: 'Cancel' }).click();
  await main.getByRole('button', { name: 'Add entry' }).click();
  await expect(form.getByLabel('Day')).toBeFocused();
  await form.getByLabel('Day').selectOption('1');
  await form.getByLabel('Period').selectOption('p1');
  await form.getByLabel('Subject').selectOption('m');
  await form.getByLabel('Teacher').selectOption('m1');
  expect(await axeViolations(page)).toEqual([]);
  await form.getByRole('button', { name: 'Save' }).click();
  const monday = main.getByRole('region', { name: 'Monday' });
  await expect(monday.getByRole('listitem')).toHaveCount(1);
  await expect(monday).toHaveAttribute('aria-current', 'date');
  expect(await axeViolations(page)).toEqual([]);

  await main.getByRole('button', { name: 'Edit: Monday, Period 1' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit entry' });
  await edit.getByLabel('Day').selectOption('2');
  await edit.getByRole('button', { name: 'Save' }).click();
  await expect(main.getByRole('region', { name: 'Tuesday' }).getByRole('listitem')).toHaveCount(1);

  await main.getByRole('button', { name: 'Delete: Tuesday, Period 1' }).click();
  const confirm = page.getByRole('dialog', { name: 'Delete this entry?' });
  expect(await axeViolations(page)).toEqual([]);
  await confirm.getByRole('button', { name: 'Delete' }).click();
  await expect(main.getByText('No timetable yet')).toBeVisible();

  const lesson = { dayOfWeek: 1, timeSlotId: 'p1', isBreak: false, subjectId: 'm', staffMemberId: 'm1' };
  expect(sent).toEqual([
    { sectionId: 's1', ...lesson },
    { version: 1, ...lesson, dayOfWeek: 2 },
  ]);
});

test('a teacher opens one of their students, gives a star and takes it back', async ({ page }) => {
  const account = await schoolApi(page);
  account.userType = 4;
  account.activeContext = teacher;
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  const { id, institutionId, firstName, lastName, photoFileId, placement } = PROFILE;
  const { gender, dateOfBirth, bloodGroup } = PROFILE;
  await mockApi(page, 'students/st1', () =>
    envelope({
      id,
      institutionId,
      firstName,
      lastName,
      photoFileId,
      gender,
      dateOfBirth,
      bloodGroup,
      placement,
    }),
  );
  const sent: [string, string, unknown][] = [];
  let current = STARS;
  await mockApi(page, 'students/st1/achievements', (route) => {
    if (route.request().method() === 'POST') {
      sent.push(['POST', new URL(route.request().url()).pathname, route.request().postDataJSON()]);
      current = {
        stars: { total: 3, silver: 1, gold: 1, platinum: 1 },
        achievements: [
          { ...STARS.achievements[0]!, id: 'a3', tier: 1, description: 'Helped a classmate' },
          ...STARS.achievements,
        ],
      };
    }
    return envelope(current);
  });
  await mockApi(page, 'achievements/a3', (route) => {
    sent.push([route.request().method(), new URL(route.request().url()).pathname, null]);
    current = STARS;
    return envelope({ id: 'a3', status: 0 });
  });

  await page.goto('/school/home/');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'My students' }).click();
  await expect(page).toHaveTitle('My students · Bravynix ERP');
  const list = page.getByRole('table', { name: 'My students' });
  await expect(list.getByRole('cell', { name: 'Class 6 · SaraswathiSaraswathiSaraswathi' })).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);

  await list.getByRole('button').first().click();
  await expect(page).toHaveTitle('Student · Bravynix ERP');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Venkatanarasimha');
  await expect(page.getByText('2 stars')).toBeVisible();
  // Nothing of the family: a teacher's view ends at who the student is.
  await expect(page.getByText('12 Temple Road')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Give star' })).not.toBeFocused();
  // The card of who they are, the pages about them and their stars keep the cards' usual distance.
  const facts = page.getByText('Gender').locator('xpath=ancestor::div[contains(@class, "rounded-xl")]');
  const attendance = page.getByRole('main').getByRole('link', { name: 'Attendance' });
  const results = page.getByRole('main').getByRole('link', { name: 'Exam results' });
  const fees = page.getByRole('main').getByRole('link', { name: 'Fees' });
  const stars = page.getByText('2 stars').locator('xpath=ancestor::div[contains(@class, "rounded-xl")]');
  const boxes = [
    await facts.boundingBox(),
    await attendance.boundingBox(),
    await results.boundingBox(),
    await fees.boundingBox(),
    await stars.boundingBox(),
  ];
  for (const [index, box] of boxes.slice(1).entries()) {
    const above = boxes[index]!;
    expect(box!.y - (above.y + above.height)).toBe(16);
  }
  expect(await axeViolations(page)).toEqual([]);

  await page.getByRole('textbox', { name: /^Why the student earned it/ }).fill('Helped a classmate');
  await page.getByRole('button', { name: 'Give star' }).click();
  await expect(page.getByText('3 stars')).toBeVisible();
  await page.getByRole('button', { name: 'Take back: Helped a classmate' }).click();
  const dialog = page.getByRole('dialog', { name: 'Take back this star?' });
  expect(await axeViolations(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Take back' }).click();
  await expect(page.getByText('2 stars')).toBeVisible();
  await expect(dialog).toBeHidden();

  expect(sent).toEqual([
    ['POST', '/v1/students/st1/achievements', { tier: 1, description: 'Helped a classmate' }],
    ['DELETE', '/v1/achievements/a3', null],
  ]);
});

test('an Admin opens a staff member, blocks them and deactivates them', async ({ page }) => {
  const account = await schoolApi(page);
  account.userType = 3;
  account.activeContext = admin;
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  const sent: string[] = [];
  let current = STAFF;
  await mockApi(page, 'staff/m1', (route) => {
    if (route.request().method() === 'DELETE') {
      sent.push('DELETE');
      current = { ...current, status: 0 };
    }
    return envelope(current);
  });
  await mockApi(page, 'staff/m1/block', () => {
    sent.push('block');
    current = { ...current, isBlocked: true };
    return envelope(current);
  });

  await page.goto('/school/staff/');
  await expect(page).toHaveTitle('Staff · Bravynix ERP');
  const list = page.getByRole('table', { name: 'Teachers / Staff' });
  await expect(list.getByRole('cell', { name: /SeniorAssistantTeacher/ })).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);

  await list.getByRole('button').first().click();
  await expect(page).toHaveTitle('Staff member · Bravynix ERP');
  await expect(page.getByText('4 Lake Road')).toContainText('Bengaluru Urban, Karnataka, India');
  expect(await axeViolations(page)).toEqual([]);

  const dialog = page.getByRole('dialog');
  await page.getByRole('button', { name: 'Block access' }).click();
  expect(await axeViolations(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Block access' }).click();
  await expect(page.getByRole('button', { name: 'Unblock access' })).toBeVisible();

  await page.getByRole('button', { name: 'Deactivate' }).click();
  await dialog.getByRole('button', { name: 'Deactivate' }).click();
  await expect(page.getByText(/ deactivated$/)).toBeVisible();
  await expect(page).toHaveURL(/\/school\/staff\/$/);
  expect(sent).toEqual(['block', 'DELETE']);
});

test('an Admin adds a staff member with a degree and a contact, then edits them', async ({ page }) => {
  const account = await schoolApi(page);
  account.userType = 3;
  account.activeContext = admin;
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  const sent: unknown[] = [];
  await mockApi(page, 'staff', (route) => {
    sent.push(route.request().postDataJSON());
    return envelope(STAFF);
  });
  await mockApi(page, 'staff/m1', (route) => {
    if (route.request().method() === 'PATCH') sent.push(route.request().postDataJSON());
    return envelope(STAFF);
  });

  await page.goto('/school/staff/');
  await page.getByRole('link', { name: 'Add staff' }).click();
  await expect(page).toHaveTitle('Add staff · Bravynix ERP');
  await page.getByLabel(/^First name/).fill('Asha');
  await page.getByLabel(/^Email/).fill('asha@staff.test');
  await page.getByLabel(/^Mobile/).fill('9000000001');
  await page.getByRole('combobox', { name: /^Category/ }).selectOption('cat1');
  await page.getByRole('button', { name: 'Add education' }).click();
  await page
    .getByRole('group', { name: 'Education 1' })
    .getByLabel(/^Degree/)
    .fill('B.Ed');
  await page.getByRole('button', { name: 'Add emergency contact' }).click();
  const contact = page.getByRole('group', { name: 'Contact 1' });
  await contact.getByLabel(/^Name/).fill('Arun');
  await contact.getByLabel(/^Phone number/).fill('9000000003');
  await contact.getByRole('switch', { name: 'Primary' }).click();
  expect(await axeViolations(page)).toEqual([]);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Staff saved')).toBeVisible();
  await expect(page.getByRole('table', { name: 'Teachers / Staff' })).toBeVisible();

  await page.goto('/school/staff/view/?id=m1');
  await page.getByRole('link', { name: 'Edit staff' }).click();
  await expect(page).toHaveTitle('Edit staff · Bravynix ERP');
  await page.getByLabel(/^Nationality/).fill('Nepali');
  expect(await axeViolations(page)).toEqual([]);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page).toHaveURL(/staff\/view\/\?id=m1/);

  expect(sent).toMatchObject([
    {
      homeInstitutionId: 'i1',
      firstName: 'Asha',
      email: 'asha@staff.test',
      educations: [{ degree: 'B.Ed' }],
      emergencyContacts: [{ contactName: 'Arun', isPrimary: true }],
    },
    { version: 2, nationality: 'Nepali' },
  ]);
});

test('an Admin keeps documents with a staff member', async ({ page }) => {
  const account = await schoolApi(page);
  account.userType = 3;
  account.activeContext = admin;
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  const sent: unknown[] = [];
  let documents = DOCUMENTS;
  await mockApi(page, 'staff/m1/documents', (route) => {
    if (route.request().method() !== 'POST') return envelope(documents);
    sent.push(route.request().postDataJSON());
    documents = [{ ...DOCUMENTS[1]!, id: 'doc3', title: 'Experience letter' }, ...documents];
    return envelope(documents[0]);
  });
  await mockApi(page, 'documents/doc2', (route) => {
    sent.push(route.request().method());
    documents = documents.filter((one) => one.id !== 'doc2');
    return envelope({ id: 'doc2', status: 0 });
  });
  await mockApi(page, 'files/uploads', (route) => {
    sent.push(route.request().postDataJSON());
    return envelope({
      fileId: 'f14',
      upload: {
        url: 'https://acct.r2.cloudflarestorage.com/upload/f14',
        method: 'PUT',
        fields: {},
        headers: {},
      },
    });
  });
  await page.route('https://acct.r2.cloudflarestorage.com/upload/f14', (route) =>
    route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' } }),
  );
  await mockApi(page, 'files/f14/confirm', () => envelope({ id: 'f14' }));

  await page.goto('/school/staff/view/?id=m1');
  await page.getByRole('button', { name: /^View Appointment/ }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('img')).toBeVisible();
  expect(await dialogOverflow(dialog)).toBe(0);
  expect(await axeViolations(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Close' }).click();

  const form = page.getByRole('form', { name: 'Add a document' });
  await form.getByRole('textbox', { name: /^Title/ }).fill('Experience letter');
  await form.getByRole('button', { name: 'Add document' }).click();
  await expect(form.locator('button', { hasText: 'Choose a file' })).toBeFocused();
  expect(await axeViolations(page)).toEqual([]);
  await form
    .getByLabel('Choose a file')
    .first()
    .setInputFiles({ name: 'experience.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') });
  await expect(form.getByRole('button', { name: 'Change file' })).toBeVisible();
  await form.getByRole('button', { name: 'Add document' }).click();
  await expect(page.getByText('Experience letter added')).toBeVisible();

  await page
    .getByRole('listitem')
    .filter({ hasText: 'Degree certificate' })
    .getByRole('button', { name: 'Remove' })
    .click();
  expect(await axeViolations(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Remove' }).click();
  await expect(page.getByText('Degree certificate removed')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Degree certificate' })).toHaveCount(0);

  expect(sent).toMatchObject([
    { purpose: 6, institutionId: 'i1', contentType: 'application/pdf' },
    { title: 'Experience letter', fileId: 'f14' },
    'DELETE',
  ]);
});

test('an Owner chooses the subjects, other Institutions and Admin access of a staff member', async ({
  page,
}) => {
  const account = await schoolApi(page);
  account.userType = 2;
  account.activeContext = owner;
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  const sent: unknown[] = [];
  let current: object = STAFF;
  await mockApi(page, 'staff/m1', () => envelope(current));
  await mockApi(page, 'staff/m1/subjects', (route) => {
    const body = route.request().postDataJSON() as { subjectIds: string[] };
    sent.push(body);
    current = { ...current, ...body };
    return envelope(current);
  });
  await mockApi(page, 'staff/m1/institutions', (route) => {
    const body = route.request().postDataJSON() as { institutionIds: string[] };
    sent.push(body);
    current = { ...current, ...body };
    return envelope(current);
  });

  await page.goto('/school/staff/view/?id=m1');
  const subjects = page.getByRole('form', { name: 'Subjects they can teach' });
  await subjects.getByRole('checkbox', { name: /^Mathematics/ }).check();
  await subjects.getByRole('button', { name: 'Save subjects' }).click();
  await expect(page.getByText('Access saved')).toBeVisible();
  const institutions = page.getByRole('form', { name: 'Other Institutions' });
  await institutions.getByRole('checkbox', { name: 'Sri Vidya Pre-University College' }).check();
  await institutions.getByRole('button', { name: 'Save Institutions' }).click();
  await expect(institutions.getByRole('button', { name: 'Save Institutions' })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  // Admin access is offered at the Institution just added, and taken away at the home one.
  await mockApi(page, 'institutions/i2/admins', (route) => {
    sent.push(route.request().postDataJSON());
    return envelope({ institutionId: 'i2', staffMemberId: 'm1' });
  });
  await mockApi(page, 'institutions/i1/admins/m1', (route) => {
    sent.push(route.request().method());
    return envelope(null);
  });
  const college = page.getByRole('listitem', { name: 'Sri Vidya Pre-University College' });
  await college.getByRole('button', { name: 'Make Admin' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Make Admin' }).click();
  await expect(page.getByText(/is now an Admin of Sri Vidya Pre-University College/)).toBeVisible();
  const school = page.getByRole('listitem', { name: institution.name });
  await school.getByRole('button', { name: 'Take away Admin access' }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Cancel' })).toBeFocused();
  expect(await axeViolations(page)).toEqual([]);
  await page.getByRole('dialog').getByRole('button', { name: 'Take away Admin access' }).click();
  await expect(page.getByText(/is no longer an Admin of/)).toBeVisible();

  expect(sent).toEqual([
    { subjectIds: ['d', 'm'] },
    { institutionIds: ['i2'] },
    { staffMemberId: 'm1' },
    'DELETE',
  ]);
});

test('an Admin makes a staff member a class teacher and gives them a section', async ({ page }) => {
  const account = await schoolApi(page);
  account.userType = 3;
  account.activeContext = admin;
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  const sent: unknown[] = [];
  let classTeachers: unknown[] = [];
  let taught = [TEACHING];
  await mockApi(page, 'staff/m1', () => envelope({ ...STAFF, classTeachers }));
  await mockApi(page, 'staff/m1/class-teacher', (route) => {
    const body = route.request().postDataJSON() as { academicYearId: string; sectionId: string };
    sent.push(body);
    classTeachers = [body];
    return envelope(body);
  });
  await mockApi(page, 'teaching-assignments?*', () => ({
    ...envelope(taught),
    meta: { page: 1, limit: 100, totalItems: taught.length, totalPages: 1 },
  }));
  await mockApi(page, 'teaching-assignments', (route) => {
    sent.push(route.request().postDataJSON());
    const made = { ...TEACHING, id: 't2', subject: { id: 'd', name: 'Drawing' } };
    taught = [...taught, made];
    return envelope(made);
  });
  await mockApi(page, 'teaching-assignments/t2', (route) => {
    sent.push(route.request().method());
    taught = [TEACHING];
    return envelope(null);
  });

  await page.goto('/school/staff/view/?id=m1');
  const lead = page.getByRole('form', { name: 'Class teacher' });
  await lead.getByLabel('Section').selectOption('s1');
  await lead.getByRole('button', { name: 'Save class teacher' }).click();
  await expect(page.getByText('Class teacher saved')).toBeVisible();

  const give = page.getByRole('form', { name: 'Assign' });
  await give.getByLabel('Section').selectOption('s1');
  await give.getByLabel('Subject').selectOption('d');
  await give.getByRole('button', { name: 'Assign' }).click();
  await page.getByRole('button', { name: /^End Drawing,/ }).click();
  const dialog = page.getByRole('dialog');
  expect(await axeViolations(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'End assignment' }).click();
  await expect(page.getByRole('button', { name: /^End Drawing,/ })).toHaveCount(0);

  expect(sent).toEqual([
    { academicYearId: 'y26', sectionId: 's1' },
    { staffMemberId: 'm1', academicYearId: 'y26', sectionId: 's1', subjectId: 'd' },
    'DELETE',
  ]);
});

test('a teacher reads their own record from their profile', async ({ page }) => {
  const account = await schoolApi(page);
  account.userType = 4;
  account.activeContext = teacher;
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  await page.goto('/school/profile/');
  await page.getByRole('link', { name: 'My details' }).click();
  await expect(page).toHaveTitle('My details · Bravynix ERP');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Venkatanarasimha');
  await expect(page.getByRole('button', { name: 'Change photo' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Deactivate' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Download Degree/ })).toBeVisible();
  await expect(page.getByRole('listitem').getByRole('button', { name: 'Remove' })).toHaveCount(0);
  expect(await axeViolations(page)).toEqual([]);
});

/** How far the boxes of an open dialog scroll sideways; 0 when everything fits. */
const dialogOverflow = (dialog: Locator) =>
  dialog.evaluate((element) =>
    Math.max(...[...element.querySelectorAll('div')].map((box) => box.scrollWidth - box.clientWidth)),
  );

test('an Admin promotes a class, and one student to the next year', async ({ page }) => {
  const account = await schoolApi(page);
  account.userType = 3;
  account.activeContext = admin;
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  const sent: [string, unknown, boolean][] = [];
  const note = (route: Route) =>
    sent.push([
      new URL(route.request().url()).pathname,
      route.request().postDataJSON(),
      'idempotency-key' in route.request().headers(),
    ]);
  await mockApi(page, 'promotions', (route) => {
    note(route);
    return envelope({ promotedCount: 40, skipped: [{ studentId: 'x', reason: 'ALREADY_ENROLLED' }] });
  });
  // A student of the current year, so that the next one is offered.
  const inThisYear = { ...PROFILE, placement: { ...PROFILE.placement, academicYearId: 'y26' } };
  await mockApi(page, 'students/st1', () => envelope(inThisYear));
  await mockApi(page, 'students/st1/promote', (route) => {
    note(route);
    return envelope(inThisYear);
  });

  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/school/students/');
  const dialog = page.getByRole('dialog').first();
  const question = page.getByRole('dialog').last();
  const to = dialog.getByRole('group', { name: 'Promote to' });

  // The keyboard starts on the first field, the second time too, when the choices are already read.
  for (let time = 0; time < 2; time += 1) {
    await page.getByRole('button', { name: 'Promote a class' }).click();
    await expect(
      dialog.getByRole('group', { name: 'Promote from' }).getByRole('combobox').first(),
    ).toBeFocused();
    if (time === 0) await dialog.getByRole('button', { name: 'Cancel' }).click();
  }
  await to.getByLabel(/^Section/).selectOption('s1');
  expect(await dialogOverflow(dialog)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Promote' }).click();
  await question.getByRole('button', { name: 'Promote' }).click();
  await expect(dialog).toContainText('40 students promoted to Vivekananda');
  expect(await dialogOverflow(dialog)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('button', { name: 'Promote a class' })).toBeFocused();

  await page.goto('/school/students/view/?id=st1');
  for (let time = 0; time < 2; time += 1) {
    await page.getByRole('button', { name: 'Promote', exact: true }).click();
    await expect(to.getByRole('checkbox')).toBeFocused();
    if (time === 0) await dialog.getByRole('button', { name: 'Cancel' }).click();
  }
  await to.getByLabel(/^Section/).selectOption('s1');
  await dialog.getByLabel('Roll number').fill('7');
  expect(await dialogOverflow(dialog)).toBeLessThanOrEqual(0);
  await dialog.getByRole('button', { name: 'Promote' }).click();
  await expect(dialog).toContainText(' promoted to Vivekananda');
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('button', { name: 'Promote', exact: true })).toBeFocused();

  expect(sent).toEqual([
    [
      '/v1/promotions',
      {
        institutionId: 'i1',
        fromAcademicYearId: 'y26',
        fromClassId: 'c6',
        fromSectionId: null,
        toAcademicYearId: 'y27',
        toClassId: 'c11',
        toSectionId: 's1',
        keepRollNumbers: true,
      },
      true,
    ],
    [
      '/v1/students/st1/promote',
      { toAcademicYearId: 'y27', toClassId: 'c11', toSectionId: 's1', rollNumber: '7' },
      false,
    ],
  ]);
});

test('an Admin adds a student with a photo, then edits them', async ({ page }) => {
  const account = await schoolApi(page);
  account.userType = 3;
  account.activeContext = admin;
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  const sent: unknown[] = [];
  await mockApi(page, 'students', (route) => {
    sent.push(route.request().postDataJSON());
    return { ...envelope(PROFILE), meta: { warnings: ['AADHAAR_EXISTS_IN_SOCIETY'] } };
  });
  await mockApi(page, 'students/st1', (route) => {
    if (route.request().method() === 'PATCH') sent.push(route.request().postDataJSON());
    return envelope(PROFILE);
  });
  await mockApi(page, 'files/uploads', () =>
    envelope({
      fileId: 'f7',
      upload: {
        url: 'https://acct.r2.cloudflarestorage.com/upload/f7',
        method: 'PUT',
        fields: {},
        headers: {},
      },
    }),
  );
  await page.route('https://acct.r2.cloudflarestorage.com/upload/f7', (route) =>
    route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' } }),
  );
  await mockApi(page, 'files/f7/confirm', () => envelope({ id: 'f7' }));

  await page.goto('/school/students/');
  await page.getByRole('link', { name: 'Add student' }).click();
  await expect(page).toHaveTitle('Add student · Bravynix ERP');
  await page
    .getByLabel('Student photo')
    .setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.getByRole('button', { name: 'Change photo' })).toBeVisible();
  await page
    .getByLabel(/^First name/)
    .first()
    .fill('Asha');
  await page
    .getByLabel(/^Mobile/)
    .first()
    .fill('9000000001');
  await page.getByRole('combobox', { name: /^Class/ }).selectOption('c6');
  await page.getByRole('combobox', { name: /^Section/ }).selectOption('s6');
  await page.getByLabel(/^Roll number/).fill('12');
  const guardian = page.getByRole('group', { name: 'Guardian 1' });
  await guardian.getByLabel(/^First name/).fill('Meena');
  await guardian.getByRole('combobox', { name: /^Relation/ }).selectOption('2');
  await guardian.getByLabel(/^Mobile/).fill('9000000003');
  await guardian.getByLabel(/^Email/).fill('meena@school.test');
  expect(await axeViolations(page)).toEqual([]);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText(/added Another Institution of the Society holds/)).toBeVisible();
  await expect(page.getByRole('table', { name: 'Students' })).toBeVisible();

  await page.goto('/school/students/view/?id=st1');
  await page.getByRole('link', { name: 'Edit student' }).click();
  await expect(page).toHaveTitle('Edit student · Bravynix ERP');
  // One key over a whole date leaves part of it in the field and no value: it is refused, not saved as no date.
  const born = page.getByLabel(/^Date of birth/);
  await born.focus();
  await page.keyboard.press('Backspace');
  await expect.poll(() => born.evaluate((field: HTMLInputElement) => field.validity.badInput)).toBe(true);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(born).toHaveAccessibleDescription('Complete the date, or clear the field.');
  await born.fill('2015-04-09');
  await page.getByLabel(/^Nationality/).fill('Nepali');
  expect(await axeViolations(page)).toEqual([]);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText(/ saved$/)).toBeVisible();
  await expect(page).toHaveURL(/students\/view\/\?id=st1/);

  expect(sent).toMatchObject([
    { institutionId: 'i1', firstName: 'Asha', photoFileId: 'f7', enrolment: { sectionId: 's6' } },
    { version: 1, nationality: 'Nepali' },
  ]);
});

test('an Admin adds a guardian, moves their login and removes them', async ({ page }) => {
  const account = await schoolApi(page);
  account.userType = 3;
  account.activeContext = admin;
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  const [primary] = PROFILE.guardians;
  let guardians: object[] = [primary!];
  const sent: unknown[] = [];
  const note = (route: { request(): Request }) => {
    const request = route.request();
    const body: unknown = request.postDataJSON() ?? '';
    sent.push([request.method(), new URL(request.url()).pathname, body]);
    return body as object;
  };
  await mockApi(page, 'students/st1', () => envelope({ ...PROFILE, guardians }));
  await mockApi(page, 'students/st1/guardians', (route) => {
    guardians = [primary!, { ...note(route), id: 'g9', lastName: null, alternatePhone: null, version: 1 }];
    return envelope(null);
  });
  await mockApi(page, 'guardians/g9', (route) => {
    const change = note(route);
    guardians =
      route.request().method() === 'DELETE'
        ? [primary!]
        : [primary!, { ...guardians[1], ...change, version: 2 }];
    return envelope(null);
  });

  await page.goto('/school/students/view/?id=st1');
  await page.getByRole('button', { name: 'Add guardian' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add guardian' });
  await dialog.getByLabel(/^First name/).fill('Lata');
  await dialog.getByRole('combobox', { name: /^Relation/ }).selectOption('2');
  await dialog.getByLabel(/^Mobile/).fill('9000000005');
  await dialog.getByLabel(/^Email/).fill('lata@school.test');
  expect(await axeViolations(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { level: 3, name: 'Lata' })).toBeVisible();

  await page.getByRole('button', { name: 'Edit Lata' }).click();
  await page
    .getByRole('dialog')
    .getByLabel(/^Email/)
    .fill('lata.rao@school.test');
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click();
  const asked = page.getByRole('dialog', { name: 'Change their login email?' });
  await expect(asked).toContainText('lata.rao@school.test');
  expect(await axeViolations(page)).toEqual([]);
  await asked.getByRole('button', { name: 'Change email' }).click();
  await expect(page.getByText('lata.rao@school.test', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Remove Lata' }).click();
  expect(await axeViolations(page)).toEqual([]);
  await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click();
  await expect(page.getByRole('heading', { level: 3, name: 'Lata' })).toHaveCount(0);

  expect(sent).toMatchObject([
    ['POST', '/v1/students/st1/guardians', { firstName: 'Lata', relation: 2, isPrimary: false }],
    ['PATCH', '/v1/guardians/g9', { version: 1, email: 'lata.rao@school.test' }],
    ['DELETE', '/v1/guardians/g9', ''],
  ]);
});

test('on a narrow phone, Reload goes under the words that say someone else saved first', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  const account = await schoolApi(page);
  account.userType = 3;
  account.activeContext = admin;
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  await mockApi(page, 'guardians/g1', () => failure(409, 'VERSION_CONFLICT'), 409);
  await page.goto('/school/students/view/?id=st1');
  // Telugu has the longest words here.
  await page.getByRole('banner').getByRole('combobox').selectOption('te');
  await expect(page.locator('html')).toHaveAttribute('lang', 'te');
  await page
    .getByRole('main')
    .locator(`button[aria-label$="${'Meena'.repeat(10)}"]`)
    .click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('button[type="submit"]').click();
  const banner = dialog.getByRole('alert');
  const words = await banner.locator('p').first().boundingBox();
  const reload = await banner.getByRole('button').boundingBox();
  expect(reload!.y).toBeGreaterThanOrEqual(words!.y + words!.height);
  // The words have the width of the box, not a sliver beside the button.
  expect(words!.width).toBeGreaterThan(150);
  expect(await banner.evaluate((box) => box.scrollWidth - box.clientWidth)).toBeLessThanOrEqual(0);
});

test('an Admin changes a student’s access, place and numbers, then deactivates them', async ({ page }) => {
  const account = await schoolApi(page);
  account.userType = 3;
  account.activeContext = admin;
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  const sent: unknown[] = [];
  let student = { ...PROFILE, isBlocked: false };
  /** What was asked: how, under which path, and with what body or query. */
  const note = (route: { request(): Request }) => {
    const request = route.request();
    const url = new URL(request.url());
    sent.push([
      request.method(),
      url.pathname.split('students/st1')[1],
      url.search || (request.postDataJSON() ?? ''),
    ]);
  };
  await mockApi(page, 'students/st1', () => envelope(student));
  await mockApi(page, 'students/st1?*', (route) => {
    note(route);
    student = { ...student, status: 0 };
    return envelope(null);
  });
  await mockApi(page, 'students/st1/block', (route) => {
    note(route);
    student = { ...student, isBlocked: true };
    return envelope(student);
  });
  await mockApi(page, 'students/st1/placement', (route) => {
    note(route);
    return envelope(student);
  });
  await mockApi(page, 'students/st1/identity', (route) => {
    note(route);
    return envelope(student.identity);
  });
  await mockApi(page, 'students/st1/identity/reveal', () => envelope({ value: '234567890123' }));

  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/school/students/view/?id=st1');
  const dialog = page.getByRole('dialog');

  await page.getByRole('button', { name: 'Block parent access' }).click();
  expect(await axeViolations(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Block parent access' }).click();
  await expect(page.getByRole('button', { name: 'Restore parent access' })).toBeVisible();

  // The keyboard starts on the first field, the second time too, when the classes are already read.
  for (let time = 0; time < 2; time += 1) {
    await page.getByRole('button', { name: 'Move', exact: true }).click();
    await expect(dialog.getByLabel(/^Class/)).toBeFocused();
    if (time === 0) await dialog.getByRole('button', { name: 'Cancel' }).click();
  }
  await dialog.getByLabel(/^Roll number/).fill('14');
  expect(await axeViolations(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toBeHidden();

  await page.getByRole('button', { name: 'Show full number' }).click();
  await dialog.getByLabel(/^Reason/).fill('Needed for the transfer form');
  await dialog.getByRole('button', { name: 'Show number' }).click();
  await expect(dialog.getByText('2345 6789 0123')).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);
  // Esc closes it, and nothing of the number stays on the page.
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.getByText('2345 6789 0123')).toHaveCount(0);

  // The longest code an error can carry stays inside its box on the narrowest screen.
  await page.setViewportSize({ width: 320, height: 800 });
  await mockApi(page, 'students/st1/identity', () => failure(409, 'AADHAAR_DUPLICATE_IN_INSTITUTION'), 409);
  await page
    .getByRole('group', { name: 'Aadhaar number' })
    .getByRole('button', { name: 'Change number' })
    .click();
  await dialog.getByLabel(/^Aadhaar number/).fill('234567890123');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog.getByRole('alert')).toContainText('AADHAAR_DUPLICATE_IN_INSTITUTION');
  expect(
    await dialog.evaluate((element) =>
      Math.max(...[...element.querySelectorAll('div')].map((box) => box.scrollWidth - box.clientWidth)),
    ),
  ).toBeLessThanOrEqual(0);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  await page.getByRole('button', { name: 'Deactivate' }).click();
  await dialog.getByRole('radio', { name: 'Left the Institution' }).check();
  expect(await axeViolations(page)).toEqual([]);
  await dialog.getByRole('button', { name: 'Deactivate' }).click();
  await expect(page.getByText('Deactivated', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Deactivate' })).toHaveCount(0);
  // The cards that held the button are gone: the keyboard is not left on the page's body.
  await expect(page.getByText(/ deactivated$/)).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.activeElement === document.body)).toBe(false);

  expect(sent).toEqual([
    ['POST', '/block', ''],
    ['PATCH', '/placement', { rollNumber: '14' }],
    ['DELETE', '', '?reason=1'],
  ]);
});

test('an Admin previews the fee receipt and saves what it shows', async ({ page }) => {
  const account = await schoolApi(page);
  account.userType = 3;
  account.activeContext = admin;
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  const sent: unknown[] = [];
  let stored = RECEIPT;
  await mockApi(page, 'institutions/i1/fee-receipt', (route) => {
    if (route.request().method() === 'PUT') {
      sent.push(route.request().postDataJSON());
      stored = { ...RECEIPT, version: 3, showLogo: false, address: null as unknown as string };
    }
    return envelope(stored);
  });
  // The one call that answers with a file.
  await page.route('**/v1/institutions/i1/fee-receipt/preview', (route) => {
    const cors = {
      'Access-Control-Allow-Origin': 'http://localhost:3001',
      'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Allow-Headers': '*',
    };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    sent.push(route.request().postDataJSON());
    return route.fulfill({ status: 200, headers: cors, contentType: 'application/pdf', body: PDF });
  });
  await page.goto('/school/home/');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Fee receipt' }).click();
  await expect(page).toHaveTitle('Fee receipt · Bravynix ERP');
  const address = page.getByRole('textbox', { name: 'Address on the receipt' });
  await expect(address).toHaveValue(RECEIPT.address);
  expect(await axeViolations(page)).toEqual([]);

  await address.fill('');
  await page.getByRole('switch', { name: 'School logo' }).click();
  await page.getByRole('button', { name: 'Preview receipt' }).click();
  const dialog = page.getByRole('dialog', { name: 'Receipt preview' });
  await expect(dialog).toBeVisible();
  // The keyboard starts on Close, so Escape closes too.
  await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused();
  expect(await axeViolations(page)).toEqual([]);
  await expect(dialog.getByRole('link', { name: 'Open in a new tab' })).toHaveAttribute('href', /^blob:/);
  const saving = page.waitForEvent('download');
  await dialog.getByRole('link', { name: 'Download' }).click();
  expect((await saving).suggestedFilename()).toBe('fee-receipt-preview.pdf');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Saved. New receipts will follow this choice.')).toBeVisible();
  const choice = { showLogo: false, showAddress: true, address: null, showPhone: true, phone: null };
  expect(sent).toEqual([choice, { ...choice, version: 2 }]);
});

/** An upload of an import file (FIL-01, the store, FIL-02) and the sample of its kind (IMP-01, IMP-05). */
async function mockImportFile(page: Page, template: string, sent: unknown[]) {
  await mockApi(page, 'files/uploads', (route) => {
    sent.push(route.request().postDataJSON());
    return envelope({
      fileId: 'f12',
      upload: {
        url: 'https://acct.r2.cloudflarestorage.com/upload/f12',
        method: 'PUT',
        fields: {},
        headers: { 'Content-Type': 'text/csv' },
      },
    });
  });
  await page.route('https://acct.r2.cloudflarestorage.com/upload/f12', (route) =>
    route.fulfill({
      status: route.request().method() === 'OPTIONS' ? 204 : 200,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': '*',
        'Access-Control-Allow-Methods': 'PUT',
      },
    }),
  );
  await mockApi(page, 'files/f12/confirm', () => envelope({ id: 'f12' }));
  // The sample is a file, not an envelope.
  await page.route(`**/v1/imports/templates/${template}`, (route) => {
    const cors = {
      'Access-Control-Allow-Origin': 'http://localhost:3001',
      'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Allow-Headers': '*',
    };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    return route.fulfill({ status: 200, headers: cors, contentType: 'text/csv', body: 'Name\r\n' });
  });
}

test('an Admin uploads students from a file: the sample, the check, then the correct rows', async ({
  page,
}) => {
  const account = await schoolApi(page);
  account.userType = 3;
  account.activeContext = admin;
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  const sent: unknown[] = [];
  await mockImportFile(page, 'students', sent);
  await mockApi(page, 'imports', (route) => {
    const body = route.request().postDataJSON() as { checkOnly: boolean };
    sent.push(body);
    return envelope({ importId: body.checkOnly ? 'r1' : 'r2' });
  });
  const result = {
    totalRows: 3,
    processedRows: 3,
    importedRows: 2,
    skippedRows: 1,
    overCapacity: false,
    rowErrors: [] as unknown[],
  };
  // A cell as long as a mistake repeats, with nowhere to break it.
  const long = 'Ninth'.repeat(50);
  await mockApi(page, 'imports/r1', () =>
    envelope({
      id: 'r1',
      checkOnly: true,
      runStatus: 3,
      error: null,
      result: {
        ...result,
        rowErrors: [
          {
            row: 3,
            column: 'Class',
            value: long,
            message: `'${long}' is not a recognized class`,
            fix: 'Write a class of your school',
          },
        ],
      },
    }),
  );
  await mockApi(page, 'imports/r2', () =>
    envelope({ id: 'r2', checkOnly: false, runStatus: 3, error: null, result }),
  );

  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/school/students/');
  await page.getByRole('link', { name: 'Upload from a file' }).click();
  await expect(page).toHaveTitle('Upload students · Bravynix ERP');
  await expect(page.getByRole('combobox', { name: /^Academic year/ })).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);

  const saving = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download sample file' }).click();
  expect((await saving).suggestedFilename()).toBe('students-sample.csv');

  await page
    .getByLabel('Choose CSV file')
    .and(page.locator('input'))
    // What Windows calls a CSV file with a spreadsheet program installed.
    .setInputFiles({ name: 'new.csv', mimeType: 'application/vnd.ms-excel', buffer: Buffer.from('a\n') });
  await page.getByRole('combobox', { name: /^Academic year/ }).selectOption('y26');
  await page.getByRole('button', { name: 'Check file' }).click();

  await expect(page.getByRole('heading', { name: '2 rows are ready, 1 has a mistake' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Row 3 · Class' })).toBeVisible();
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  expect(await axeViolations(page)).toEqual([]);

  await page.getByRole('button', { name: 'Add the 2 correct rows' }).click();
  await expect(page.getByRole('heading', { name: 'Upload finished' })).toBeVisible();
  // The button that was pressed is gone: the keyboard is on what took its place.
  await expect
    .poll(() => page.evaluate(() => document.activeElement?.textContent))
    .toContain('Upload finished');
  expect(sent).toEqual([
    { purpose: 12, institutionId: 'i1', contentType: 'text/csv', sizeBytes: 2, fileName: 'new.csv' },
    { institutionId: 'i1', importType: 1, fileId: 'f12', academicYearId: 'y26', checkOnly: true },
    { institutionId: 'i1', importType: 1, fileId: 'f12', academicYearId: 'y26', checkOnly: false },
  ]);
  await page.getByRole('link', { name: 'Done' }).click();
  await expect(page).toHaveURL(/\/school\/students\/$/);
});

test('an Admin uploads staff from a file, which joins no academic year', async ({ page }) => {
  const account = await schoolApi(page);
  account.userType = 3;
  account.activeContext = admin;
  await mockApi(page, 'auth/refresh', () => envelope({ accessToken: 'school-1' }));
  const sent: unknown[] = [];
  await mockImportFile(page, 'staff', sent);
  await mockApi(page, 'imports', (route) => {
    const body = route.request().postDataJSON() as { checkOnly: boolean };
    sent.push(body);
    return envelope({ importId: body.checkOnly ? 'r1' : 'r2' });
  });
  const result = {
    totalRows: 2,
    processedRows: 2,
    importedRows: 2,
    skippedRows: 0,
    overCapacity: false,
    rowErrors: [],
  };
  await mockApi(page, 'imports/r1', () =>
    envelope({ id: 'r1', checkOnly: true, runStatus: 3, error: null, result }),
  );
  await mockApi(page, 'imports/r2', () =>
    envelope({ id: 'r2', checkOnly: false, runStatus: 3, error: null, result }),
  );

  await page.goto('/school/staff/');
  await page.getByRole('link', { name: 'Upload from a file' }).click();
  await expect(page).toHaveTitle('Upload staff · Bravynix ERP');
  await expect(page.getByText('EmploymentType')).toBeVisible();
  await expect(page.getByRole('combobox', { name: /^Academic year/ })).toHaveCount(0);
  expect(await axeViolations(page)).toEqual([]);

  const saving = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download sample file' }).click();
  expect((await saving).suggestedFilename()).toBe('staff-sample.csv');
  await page
    .getByLabel('Choose CSV file')
    .and(page.locator('input'))
    .setInputFiles({ name: 'staff.csv', mimeType: 'text/csv', buffer: Buffer.from('a\n') });
  await page.getByRole('button', { name: 'Check file' }).click();
  await page.getByRole('button', { name: 'Add 2 staff' }).click();
  await expect(page.getByRole('heading', { name: 'Upload finished' })).toBeVisible();
  expect(sent).toEqual([
    { purpose: 12, institutionId: 'i1', contentType: 'text/csv', sizeBytes: 2, fileName: 'staff.csv' },
    { institutionId: 'i1', importType: 2, fileId: 'f12', checkOnly: true },
    { institutionId: 'i1', importType: 2, fileId: 'f12', checkOnly: false },
  ]);
  await page.getByRole('link', { name: 'Done' }).click();
  await expect(page).toHaveURL(/\/school\/staff\/$/);
});
