import type { Route } from 'next';

export const classroomStudentHref = (id: string) =>
  `/school/my-students/view?id=${encodeURIComponent(id)}` as Route;
