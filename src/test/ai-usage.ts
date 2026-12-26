import type { AiUsageRow } from '@/features/ai-usage/types';

/** An Institution's AI row as PLT-46 sends it. */
export function usageRow(patch: Partial<AiUsageRow> = {}): AiUsageRow {
  return {
    institutionId: 'i1',
    institutionName: 'Sri Vidya High School',
    societyId: 's1',
    societyName: 'Sri Vidya Education Society',
    aiEnabled: true,
    monthlyQuestionCap: null,
    effectiveCap: 3000,
    questionsToday: 42,
    questionsThisMonth: 1200,
    inputTokensThisMonth: 4_800_000,
    outputTokensThisMonth: 600_000,
    estimatedCostInr: '74.4000',
    capUsedPercent: 40,
    costPerQuestionInr: '0.2000',
    costFromOwnUse: true,
    version: 3,
    ...patch,
  };
}
