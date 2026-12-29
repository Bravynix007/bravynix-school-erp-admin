'use client';

import { StatusChip, type StatusTone } from '@/components/ui/status-chip';
import { formatSchoolDate } from '@/lib/format/date';
import { useWords, type WordKey } from '@/words/words';
import { HomeSection } from './home-section';
import type { HomeEnquiry } from './types';

/** The words and colour of each enquiry status, 1 New to 7 Closed (API design 10.29). */
const STATUS: Record<number, { word: WordKey; tone: StatusTone }> = {
  1: { word: 'enquiryStatusNew', tone: 'info' },
  2: { word: 'enquiryStatusFollowUp', tone: 'info' },
  3: { word: 'enquiryStatusVisited', tone: 'info' },
  4: { word: 'enquiryStatusInterested', tone: 'warning' },
  5: { word: 'enquiryStatusAdmitted', tone: 'success' },
  6: { word: 'enquiryStatusNotInterested', tone: 'neutral' },
  7: { word: 'enquiryStatusClosed', tone: 'neutral' },
};

/** Admission enquiries: the follow-ups that are due, or the latest ones. */
export function EnquiriesCard({
  title,
  empty,
  enquiries,
}: {
  title: string;
  empty: string;
  enquiries: HomeEnquiry[];
}) {
  const t = useWords();
  return (
    <HomeSection title={title} empty={empty}>
      {enquiries.map((enquiry) => {
        const status = STATUS[enquiry.enquiryStatus];
        // An enquiry that ended or was admitted has nothing left to follow up.
        const followUp = enquiry.enquiryStatus <= 4 ? enquiry.followUpDate : null;
        return (
          <div key={enquiry.id}>
            <p className="text-body font-semibold break-words">{enquiry.studentName}</p>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-caption text-ink-secondary">
              {enquiry.className}
              {status ? <StatusChip tone={status.tone} label={t(status.word as 'enquiryStatusNew')} /> : null}
            </p>
            {followUp ? (
              <p className="mt-1 text-caption text-ink-secondary">
                {t('homeEnquiryFollowUp', { date: formatSchoolDate(followUp) })}
              </p>
            ) : null}
          </div>
        );
      })}
    </HomeSection>
  );
}
