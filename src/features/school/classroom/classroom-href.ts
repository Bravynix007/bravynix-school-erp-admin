import type { Route } from 'next';

export const classroomStudentHref = (id: string) =>
  `/school/my-students/view?id=${encodeURIComponent(id)}` as Route;

export const classroomResultsHref = (id: string) =>
  `/school/my-students/results?id=${encodeURIComponent(id)}` as Route;

export const classroomAttendanceHref = (id: string) =>
  `/school/my-students/attendance?id=${encodeURIComponent(id)}` as Route;

export const classroomFeesHref = (id: string) =>
  `/school/my-students/fees?id=${encodeURIComponent(id)}` as Route;
