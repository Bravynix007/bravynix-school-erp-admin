import { describe, expect, it } from 'vitest';
import { RUN_STATUS_LABEL, RunStatus, inProgress, pollInterval } from './operations';

const at = (iso: string) => Date.parse(iso);

describe('operations (API design 16.2)', () => {
  it('names each run status', () => {
    expect(RUN_STATUS_LABEL).toEqual({ 1: 'Queued', 2: 'Running', 3: 'Completed', 4: 'Failed' });
    expect([1, 2, 3, 4].map(inProgress)).toEqual([true, true, false, false]);
  });

  it('asks every 2 seconds for the first 30 seconds of a run, then every 5', () => {
    const run = { runStatus: RunStatus.Running, createdAt: '2026-12-23T05:30:00.000Z' };
    expect(pollInterval([run], at('2026-12-23T05:30:29.000Z'))).toBe(2000);
    expect(pollInterval([run], at('2026-12-23T05:30:30.000Z'))).toBe(5000);
  });

  it('goes by the youngest run still in progress, and stops once none is', () => {
    const old = { runStatus: RunStatus.Queued, createdAt: '2026-12-23T05:00:00.000Z' };
    const young = { runStatus: RunStatus.Running, createdAt: '2026-12-23T05:30:00.000Z' };
    const done = { runStatus: RunStatus.Completed, createdAt: '2026-12-23T05:30:10.000Z' };
    expect(pollInterval([done, old, young], at('2026-12-23T05:30:05.000Z'))).toBe(2000);
    expect(
      pollInterval([done, { ...young, runStatus: RunStatus.Failed }], at('2026-12-23T05:30:05.000Z')),
    ).toBe(false);
    expect(pollInterval([])).toBe(false);
  });
});
