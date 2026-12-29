import { api, type ApiClient } from '@/lib/api/client';
import { getPage } from '@/lib/api/lists';
import type { GuardianChange, NewGuardian, NewStudent, StudentChange } from './student-values';
import type {
  ClassCorrection,
  ClassroomStudent,
  ClassPromotion,
  IdentityChange,
  LeavingReason,
  Move,
  Promotion,
  PromotionResult,
  Student,
  StudentFilter,
  StudentSummary,
} from './types';

export interface StudentListQuery extends StudentFilter {
  institutionId: string;
  page: number;
  limit: number;
  /** Sent only from 2 characters: the API refuses shorter searches. */
  q: string;
}

/** STU-01 to STU-12, PRM-01 and GDN-02 to GDN-04. */
export function createStudentsApi(client: ApiClient = api) {
  const one = (id: string) => `students/${encodeURIComponent(id)}`;
  const guardian = (id: string) => `guardians/${encodeURIComponent(id)}`;
  /** A write whose answer comes with the second looks the server asked for. */
  async function written<T>(
    path: string,
    method: 'POST' | 'PATCH' | 'PUT',
    body: unknown,
    idempotencyKey?: string,
  ) {
    const envelope = await client.request<T>(path, { method, body, idempotencyKey });
    const meta = envelope.meta as { warnings?: string[] } | null;
    return { data: envelope.data!, warnings: meta?.warnings ?? [] };
  }
  return {
    list: ({ q, academicYearId, classId, sectionId, ...page }: StudentListQuery) =>
      getPage<StudentSummary>(
        'students',
        {
          ...page,
          q: q.trim().length >= 2 ? q.trim() : undefined,
          academicYearId: academicYearId || undefined,
          classId: classId || undefined,
          sectionId: sectionId || undefined,
        },
        client,
      ),
    get: (id: string) => client.data<Student>(one(id)),
    /** STU-03 answers a teacher with less. */
    getInClassroom: (id: string) => client.data<ClassroomStudent>(one(id)),
    /** The student added, and the second looks the server asked for, such as a section over its capacity. */
    create: (body: NewStudent) => written<Student>('students', 'POST', body),
    update: (id: string, body: StudentChange | { version: number; photoFileId: string | null }) =>
      client.data<Student>(one(id), { method: 'PATCH', body }),
    block: (id: string, block: boolean) =>
      client.data<Student>(`${one(id)}/${block ? 'block' : 'unblock'}`, { method: 'POST' }),
    setIdentity: (id: string, change: IdentityChange) =>
      written<Student['identity']>(`${one(id)}/identity`, 'PUT', change),
    async revealAadhaar(id: string, reason: string) {
      const body = { field: 'aadhaar', reason };
      const path = `${one(id)}/identity/reveal`;
      return (await client.data<{ value: string }>(path, { method: 'POST', body })).value;
    },
    move: (id: string, move: Move) => written<Student>(`${one(id)}/placement`, 'PATCH', move),
    correctClass: (id: string, correction: ClassCorrection) =>
      written<Student>(`${one(id)}/class`, 'PATCH', correction),
    promote: (id: string, promotion: Promotion) => written<Student>(`${one(id)}/promote`, 'POST', promotion),
    promoteClass: (promotion: ClassPromotion, idempotencyKey: string) =>
      written<PromotionResult>('promotions', 'POST', promotion, idempotencyKey),
    deactivate: (id: string, reason: LeavingReason) =>
      client.data<unknown>(one(id), { method: 'DELETE', query: { reason } }),
    addGuardian: (studentId: string, body: NewGuardian) =>
      client.data<unknown>(`${one(studentId)}/guardians`, { method: 'POST', body }),
    updateGuardian: (guardianId: string, body: GuardianChange) =>
      client.data<unknown>(guardian(guardianId), { method: 'PATCH', body }),
    removeGuardian: (guardianId: string) => client.data<unknown>(guardian(guardianId), { method: 'DELETE' }),
  };
}

export const studentsApi = createStudentsApi();
