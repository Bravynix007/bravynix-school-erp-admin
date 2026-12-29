import { api, type ApiClient } from '@/lib/api/client';
import { getPage } from '@/lib/api/lists';
import type { NewStaff, StaffChange } from './staff-values';
import type {
  ClassTeacher,
  NewTeaching,
  StaffDocument,
  StaffMember,
  StaffSummary,
  TeachingAssignment,
} from './types';

export interface StaffListQuery {
  institutionId: string;
  page: number;
  limit: number;
  /** Sent only from 2 characters: the API refuses shorter searches. */
  q: string;
}

/** The most entries one page of a list holds (API design 13.1). */
const PAGE = 100;

/** STF-01 to STF-12, STF-14 to STF-16, DOC-03 and ASG-01 to ASG-03. */
export function createStaffApi(client: ApiClient = api) {
  const one = (id: string) => `staff/${encodeURIComponent(id)}`;
  return {
    list: ({ q, ...page }: StaffListQuery) =>
      getPage<StaffSummary>('staff', { ...page, q: q.trim().length >= 2 ? q.trim() : undefined }, client),
    get: (id: string) => client.data<StaffMember>(one(id)),
    create: (body: NewStaff) => client.data<StaffMember>('staff', { method: 'POST', body }),
    update: (id: string, body: StaffChange) => client.data<StaffMember>(one(id), { method: 'PATCH', body }),
    deactivate: (id: string) => client.data<unknown>(one(id), { method: 'DELETE' }),
    block: (id: string, block: boolean) =>
      client.data<StaffMember>(`${one(id)}/${block ? 'block' : 'unblock'}`, { method: 'POST' }),
    setAadhaar: (id: string, aadhaar: string | null) =>
      client.data<unknown>(`${one(id)}/identity`, { method: 'PUT', body: { aadhaar } }),
    async revealAadhaar(id: string, reason: string) {
      const body = { field: 'aadhaar', reason };
      const path = `${one(id)}/identity/reveal`;
      return (await client.data<{ value: string }>(path, { method: 'POST', body })).value;
    },
    documents: (id: string) => client.data<StaffDocument[]>(`${one(id)}/documents`),
    attachDocument: (id: string, body: { title: string; fileId: string }) =>
      client.data<StaffDocument>(`${one(id)}/documents`, { method: 'POST', body }),
    removeDocument: (documentId: string) =>
      client.data<unknown>(`documents/${encodeURIComponent(documentId)}`, { method: 'DELETE' }),
    setSubjects: (id: string, subjectIds: string[]) =>
      client.data<StaffMember>(`${one(id)}/subjects`, { method: 'PUT', body: { subjectIds } }),
    setInstitutions: (id: string, institutionIds: string[]) =>
      client.data<StaffMember>(`${one(id)}/institutions`, { method: 'PUT', body: { institutionIds } }),
    setClassTeacher: (id: string, body: { academicYearId: string; sectionId: string | null }) =>
      client.data<ClassTeacher | null>(`${one(id)}/class-teacher`, { method: 'PUT', body }),
    /** All a member teaches in a year: the list is read a page at a time. */
    async teaching(query: { institutionId: string; academicYearId: string; staffMemberId: string }) {
      const all: TeachingAssignment[] = [];
      for (let page = 1; ; page += 1) {
        const list = { ...query, page, limit: PAGE };
        const { items, meta } = await getPage<TeachingAssignment>('teaching-assignments', list, client);
        all.push(...items);
        if (page >= meta.totalPages) return all;
      }
    },
    assignTeaching: (body: NewTeaching) =>
      client.data<TeachingAssignment>('teaching-assignments', { method: 'POST', body }),
    endTeaching: (assignmentId: string) =>
      client.data<unknown>(`teaching-assignments/${encodeURIComponent(assignmentId)}`, { method: 'DELETE' }),
    setPhoto: (id: string, photoFileId: string | null) =>
      client.data<StaffMember>(`${one(id)}/photo`, { method: 'PUT', body: { photoFileId } }),
  };
}

export const staffApi = createStaffApi();
