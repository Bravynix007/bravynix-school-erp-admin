'use client';

import { useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useCallback, useEffect } from 'react';
import { ApiError } from '@/lib/api/api-error';
import { saveFile } from '@/lib/files/save-file';
import { uploadFile } from '@/lib/files/upload-file';
import { importsApi } from './imports-api';
import { RUN_DONE, RUN_FAILED, type ImportRun, type StartImport } from './types';

/** The purpose of an import file (API design 15.2). */
const IMPORT_FILE = 12;

/** The server asks for a look every 2 seconds; after 30 seconds of them, every 5 will do. */
const FAST_MS = 2000;
const SLOW_MS = 5000;
const FAST_LOOKS = 15;

/** The worker is finished with it: nothing more will change. */
export function isSettled(run: ImportRun): boolean {
  return run.runStatus === RUN_DONE || run.runStatus === RUN_FAILED;
}

/**
 * The file as the API takes it. What a browser calls a `.csv` file depends on the computer, and it may call it a
 * spreadsheet, so the name decides.
 */
function asCsv(file: File): File {
  if (!/\.csv$/i.test(file.name)) {
    throw new ApiError(415, 'FILE_TYPE_NOT_ALLOWED', "This type of file can't be used here.", null);
  }
  return new File([file], file.name, { type: 'text/csv' });
}

/** Sends the filled file of an Institution (FIL-01 and FIL-02). */
export function useImportFile(institutionId: string) {
  return useMutation({
    mutationFn: async (file: File) => uploadFile({ purpose: IMPORT_FILE, institutionId }, asCsv(file)),
  });
}

/** IMP-01 or IMP-05: reads the sample file and hands it to the browser. */
export function useSample(template: string) {
  return useMutation({
    mutationFn: async () => saveFile(await importsApi.sample(template), `${template}-sample.csv`),
  });
}

function useReadAgain(changes: readonly QueryKey[]) {
  const queryClient = useQueryClient();
  return useCallback(
    () => Promise.all(changes.map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
    [queryClient, changes],
  );
}

/**
 * IMP-02. What an import changes is read again however its start ends: an answer that was lost may hide one that
 * did start.
 */
export function useStartImport(changes: readonly QueryKey[]) {
  const readAgain = useReadAgain(changes);
  return useMutation({
    mutationFn: ({ body, key }: { body: StartImport; key: string }) => importsApi.start(body, key),
    onSettled: (_data, _error, { body }) => (body.checkOnly ? undefined : readAgain()),
  });
}

/** IMP-03, asked until the run is settled; a look that fails ends the asking, and `refetch` takes it up again. */
export function useImportRun(importId: string | null, changes: readonly QueryKey[]) {
  const readAgain = useReadAgain(changes);
  const run = useQuery({
    queryKey: ['school', 'imports', importId],
    queryFn: () => importsApi.get(importId!),
    enabled: importId !== null,
    refetchInterval: ({ state }) => {
      if (state.error || (state.data && isSettled(state.data))) return false;
      return state.dataUpdateCount <= FAST_LOOKS ? FAST_MS : SLOW_MS;
    },
  });
  const added = run.data !== undefined && !run.data.checkOnly && isSettled(run.data);
  useEffect(() => {
    if (added) void readAgain();
  }, [added, readAgain]);
  return run;
}
