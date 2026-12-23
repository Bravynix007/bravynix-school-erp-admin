/**
 * The operation resource of a long job (API design 16.2): a student import or a full Institution export. The console
 * and the app poll it the same way.
 */
export const RunStatus = {
  Queued: 1,
  Running: 2,
  Completed: 3,
  Failed: 4,
} as const;
export type RunStatus = (typeof RunStatus)[keyof typeof RunStatus];

export type RunStatusLabel = 'Queued' | 'Running' | 'Completed' | 'Failed';

export const RUN_STATUS_LABEL: Record<RunStatus, RunStatusLabel> = {
  [RunStatus.Queued]: 'Queued',
  [RunStatus.Running]: 'Running',
  [RunStatus.Completed]: 'Completed',
  [RunStatus.Failed]: 'Failed',
};

/** Still Queued or Running: the worker has not settled it. */
export const inProgress = (runStatus: number): boolean =>
  runStatus === RunStatus.Queued || runStatus === RunStatus.Running;

const FAST_POLL_MS = 2_000;
const SLOW_POLL_MS = 5_000;
const FAST_FOR_MS = 30_000;

/**
 * How long to wait before asking again (API design 16.2): every 2 seconds for the first 30 seconds of a run, then
 * every 5 seconds; `false` once nothing is in progress, so polling stops at Completed or Failed.
 */
export function pollInterval(
  runs: readonly { runStatus: number; createdAt: string }[],
  now: number = Date.now(),
): number | false {
  const running = runs.filter((run) => inProgress(run.runStatus));
  if (running.length === 0) return false;
  const youngest = Math.max(...running.map((run) => Date.parse(run.createdAt)));
  return now - youngest < FAST_FOR_MS ? FAST_POLL_MS : SLOW_POLL_MS;
}
