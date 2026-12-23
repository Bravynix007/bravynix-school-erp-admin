import type { ExportRun } from '@/features/exports/types';
import type { Page } from '@/lib/api/lists';

export const exportRun = (changes: Partial<ExportRun> = {}): ExportRun => ({
  id: 'e1',
  kind: 'export',
  runStatus: 3,
  institutionId: 'i1',
  includesSensitive: false,
  createdAt: '2026-12-23T05:30:00.000Z',
  startedAt: '2026-12-23T05:30:02.000Z',
  finishedAt: '2026-12-23T05:30:41.000Z',
  result: {
    fileId: 'f1',
    tables: [
      { name: 'students', rows: 412 },
      { name: 'staff_members', rows: 38 },
      { name: 'fee_receipts', rows: 1250 },
    ],
  },
  error: null,
  ...changes,
});

/** One page of PLT-51, newest first. */
export const exportPage = (items: ExportRun[]): Page<ExportRun> => ({
  items,
  meta: { page: 1, limit: 20, totalItems: items.length, totalPages: 1 },
});
