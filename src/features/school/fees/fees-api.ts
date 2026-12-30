import { api, type ApiClient } from '@/lib/api/client';
import { ApiError } from '@/lib/api/api-error';
import type { PageMeta } from '@/lib/api/envelope';
import type { Page } from '@/lib/api/lists';
import type {
  FeeScope,
  FeeStructure,
  FeeStructureChange,
  FeeStudent,
  FeeSummary,
  FeeAccount,
  FeeTab,
  FeeYear,
  NewFeeStructure,
  NewPayment,
  PaymentStatus,
} from './types';

export interface FeeSummaryQuery extends FeeScope {
  page: number;
  limit: number;
  /** Narrows the students listed, never the tiles. */
  paymentStatus?: PaymentStatus;
}

/** The tiles and one page of students, each with an `id` for the table. */
export interface FeeSummaryPage {
  summary: FeeSummary;
  students: Page<FeeStudent & { id: string }>;
}

const scopeQuery = ({ institutionId, academicYearId, classId, sectionId }: FeeScope) => ({
  institutionId,
  classId,
  academicYearId: academicYearId || undefined,
  sectionId: sectionId || undefined,
});

/** FEE-01 to FEE-12, FEE-14 and FEE-15. */
export function createFeesApi(client: ApiClient = api) {
  const one = (id: string) => `fee-structures/${encodeURIComponent(id)}`;
  const accountOf = (id: string) => `fee-accounts/${encodeURIComponent(id)}`;
  return {
    /** The structure that applies: a section's own, else its class's; null when neither has one. */
    applying: (scope: FeeScope) =>
      client.data<FeeStructure | null>('fee-structures', { query: scopeQuery(scope) }),
    structure: (id: string) => client.data<FeeStructure>(one(id)),
    add: (body: NewFeeStructure) => client.data<FeeStructure>('fee-structures', { method: 'POST', body }),
    change: (id: string, body: FeeStructureChange) =>
      client.data<FeeStructure>(one(id), { method: 'PATCH', body }),
    deactivate: (id: string) => client.data<unknown>(one(id), { method: 'DELETE' }),
    /** FEE-07: one year's account and the years to choose among; an empty year is the current one. */
    async account(studentId: string, academicYearId: string): Promise<FeeTab> {
      const envelope = await client.request<FeeAccount | null>(
        `students/${encodeURIComponent(studentId)}/fee-account`,
        { query: { academicYearId: academicYearId || undefined } },
      );
      const years = (envelope.meta as { years?: FeeYear[] } | null)?.years ?? [];
      return { account: envelope.data, years };
    },
    /** FEE-12: records a payment, which gets the next receipt number. The key makes a second send harmless. */
    pay: (accountId: string, body: NewPayment, idempotencyKey: string) =>
      client.data<{ receipt: { receiptNo: string } }>(`${accountOf(accountId)}/payments`, {
        method: 'POST',
        body,
        idempotencyKey,
      }),
    /** FEE-08: the additional discount with its note, both replaced. */
    setConcession: (
      accountId: string,
      body: { version: number; additionalConcessionAmount: string; concessionNote?: string },
    ) => client.data<FeeAccount>(`${accountOf(accountId)}/concession`, { method: 'PUT', body }),
    /** FEE-09. */
    revertConcession: (accountId: string, version: number) =>
      client.data<FeeAccount>(`${accountOf(accountId)}/concession`, { method: 'DELETE', query: { version } }),
    /** FEE-10: what this student is given off one category. */
    setLineDiscount: (
      accountId: string,
      categoryId: string,
      body: { version: number; discountAmount: string },
    ) =>
      client.data<FeeAccount>(`${accountOf(accountId)}/lines/${encodeURIComponent(categoryId)}/discount`, {
        method: 'PUT',
        body,
      }),
    /** FEE-11: every instalment's amount. */
    setInstalments: (
      accountId: string,
      body: { version: number; instalments: { instalmentNo: number; amountDue: string }[] },
    ) => client.data<FeeAccount>(`${accountOf(accountId)}/instalments`, { method: 'PUT', body }),
    /** FEE-14: the receipt stays, marked, and the balance goes back up. */
    cancel: (receiptId: string, reason: string) =>
      client.data<unknown>(`fee-receipts/${encodeURIComponent(receiptId)}/cancel`, {
        method: 'POST',
        body: { reason },
      }),
    /** FEE-15: a link of five minutes to the receipt's PDF, which the browser saves. */
    receiptLink: (receiptId: string) =>
      client.data<{ url: string }>(`fee-receipts/${encodeURIComponent(receiptId)}/download`),
    async summary({ page, limit, paymentStatus, ...scope }: FeeSummaryQuery): Promise<FeeSummaryPage> {
      const envelope = await client.request<{ summary: FeeSummary; students: FeeStudent[] }>('fees/summary', {
        query: { ...scopeQuery(scope), page, limit, paymentStatus },
      });
      const meta = envelope.meta;
      if (!envelope.data || !meta || !('totalItems' in meta)) {
        throw new ApiError(500, 'UNEXPECTED_RESPONSE', 'Something went wrong', envelope.requestId);
      }
      const items = envelope.data.students.map((student) => ({ ...student, id: student.studentId }));
      return { summary: envelope.data.summary, students: { items, meta: meta as PageMeta } };
    },
  };
}

export const feesApi = createFeesApi();
