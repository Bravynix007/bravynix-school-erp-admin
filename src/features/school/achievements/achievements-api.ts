import { api, type ApiClient } from '@/lib/api/client';
import type { Achievement, NewStar, Stars } from './types';

/** ACH-01 to ACH-03. */
export function createAchievementsApi(client: ApiClient = api) {
  const ofStudent = (studentId: string) => `students/${encodeURIComponent(studentId)}/achievements`;
  return {
    list: (studentId: string) => client.data<Stars>(ofStudent(studentId)),
    give: (studentId: string, star: NewStar) =>
      client.data<Achievement>(ofStudent(studentId), { method: 'POST', body: star }),
    remove: (id: string) =>
      client.data<unknown>(`achievements/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  };
}

export const achievementsApi = createAchievementsApi();
