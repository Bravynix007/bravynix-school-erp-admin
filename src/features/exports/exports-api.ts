import { api, type ApiClient } from '@/lib/api/client';
import { getPage, type Page } from '@/lib/api/lists';
import type { DownloadLink, ExportRun, ExportStarted, StartExportBody } from './types';

/** How many recent runs the Export tab shows; runs are removed 7 days after they finish. */
export const RECENT_EXPORTS = 20;

/** The full Institution export calls PLT-38 and PLT-50 to PLT-52 (API design 16; PRD decision 36). */
export function createExportsApi(client: ApiClient = api) {
  const ofInstitution = (institutionId: string) =>
    `platform/institutions/${encodeURIComponent(institutionId)}/exports`;
  return {
    /** PLT-51: the Institution's runs, newest first. */
    recent: (institutionId: string): Promise<Page<ExportRun>> =>
      getPage<ExportRun>(ofInstitution(institutionId), { page: 1, limit: RECENT_EXPORTS }, client),
    /** PLT-38: one run at a time for an Institution; the key makes a retry safe. */
    start: (institutionId: string, body: StartExportBody, idempotencyKey: string) =>
      client.data<ExportStarted>(ofInstitution(institutionId), { method: 'POST', body, idempotencyKey }),
    /** PLT-52: an audited five-minute link to the ZIP of a Completed run. */
    downloadLink: (exportId: string) =>
      client.data<DownloadLink>(`platform/exports/${encodeURIComponent(exportId)}/download`),
  };
}

export const exportsApi = createExportsApi();
