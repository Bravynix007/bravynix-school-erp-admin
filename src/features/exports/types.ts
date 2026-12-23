import type { RunStatus } from '@/lib/api/operations';

/** One CSV file of an export and how many rows it holds. */
export interface ExportedTable {
  name: string;
  rows: number;
}

/** A full Institution export as PLT-50 and PLT-51 answer it (API design 16.2). */
export interface ExportRun {
  id: string;
  kind: 'export';
  runStatus: RunStatus;
  institutionId: string;
  /** A legal export: Aadhaar numbers and reported chats are in it. */
  includesSensitive: boolean;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  result: { fileId: string; tables: ExportedTable[] } | null;
  error: { code: string; message: string } | null;
}

/** The body of PLT-38. */
export interface StartExportBody {
  includesSensitive?: true;
  reason?: string;
}

/** PLT-38's answer: the run to poll. */
export interface ExportStarted {
  exportId: string;
  runStatus: RunStatus;
}

/** PLT-52's answer: a link that downloads the ZIP for five minutes. */
export interface DownloadLink {
  url: string;
  expiresAt: string;
}
