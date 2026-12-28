'use client';

import { ProgressBar } from '@/components/ui/progress';
import { StatusChip } from '@/components/ui/status-chip';
import { useWords } from '@/words/words';
import { classSection, figure } from './format';
import { HomeSection } from './home-section';
import type { HomeMarks, HomeResult } from './types';

/** The results last published for a teacher's sections. */
export function ResultsCard({ results }: { results: HomeResult[] }) {
  const t = useWords();
  return (
    <HomeSection title={t('homeRecentResults')} empty={t('homeRecentResultsNone')}>
      {results.map((result) => {
        const { passedStudents: passed, totalStudents: total } = result;
        const average = result.classAveragePercentage;
        const summary = t('resultsSummary', { passed, total });
        return (
          <div key={result.publicationId}>
            <p className="text-body font-semibold break-words">{result.exam.name}</p>
            <p className="text-caption break-words text-ink-secondary">
              {[
                classSection(result.section.className, result.section.name),
                t('homeResultPassed', { passed, total }),
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
            <div className="mt-2">
              <ProgressBar value={passed} max={total} label={summary} valueText={summary} />
            </div>
            {average === null ? null : (
              <p className="mt-1 text-caption">
                <span aria-hidden="true">
                  {figure(Number(average))}% {t('homeClassAverageShort')}
                </span>
                <span className="sr-only">
                  {t('resultsAverage', { percentage: figure(Number(average)) })}
                </span>
              </p>
            )}
          </div>
        );
      })}
    </HomeSection>
  );
}

/** The latest published results of a parent's child, without the subjects. */
export function MarksCard({ marks }: { marks: HomeMarks[] }) {
  const t = useWords();
  return (
    <HomeSection title={t('homeRecentMarks')} empty={t('homeRecentMarksNone')}>
      {marks.map((result) => {
        const line = t('homeMarksLine', {
          obtained: figure(result.totalObtained),
          total: figure(result.totalMax),
          percentage: figure(result.percentage),
        });
        return (
          <div key={result.exam.id}>
            <p className="text-body font-semibold break-words">{result.exam.name}</p>
            <p className="text-caption text-ink-secondary">
              {[line, result.gradeName ? t('resultsGrade', { grade: result.gradeName }) : null]
                .filter(Boolean)
                .join(' · ')}
            </p>
            <div className="mt-2">
              <ProgressBar value={result.percentage} label={line} />
            </div>
            {result.isPassed ? null : <StatusChip tone="error" label={t('resultsFailed')} className="mt-1" />}
          </div>
        );
      })}
    </HomeSection>
  );
}
