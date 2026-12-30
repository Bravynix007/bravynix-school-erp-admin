'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { useInstitutions } from '../institutions/use-institutions';
import { useSectionOptions, type SectionChoice } from '../section-options';
import { announcementsApi } from './announcements-api';
import { AUDIENCE, type NewAnnouncement } from './types';

/** The ones chosen from on the send form; the other two are opened from a profile. */
const CHOSEN: number[] = [AUDIENCE.all, AUDIENCE.teachers, AUDIENCE.students, AUDIENCE.section];

export interface SendChoices {
  audiences: number[];
  /** Those a message may name; none for a teacher, whose own the server works out. */
  institutions: { id: string; name: string }[];
  everyInstitution: boolean;
  /** A teacher's sections. */
  sections: SectionChoice[];
}

const NOTHING_TO_CHOOSE: SendChoices = {
  audiences: [],
  institutions: [],
  everyInstitution: false,
  sections: [],
};

/**
 * What the send form offers (ANN-02): the audiences, the Institutions an Owner or an Admin picks from, and the
 * sections a teacher picks from. A message to one person (`wanted` false) has nothing to choose and reads nothing.
 * `choices` is absent until all of it has been read.
 */
export function useSendChoices(wanted: boolean): {
  choices: SendChoices | undefined;
  /** Why it cannot be, once a read has failed. */
  error: unknown;
  retry: () => Promise<unknown>;
} {
  const audiences = useQuery({
    queryKey: ['school', 'announcement-audiences'],
    queryFn: announcementsApi.audiences,
    enabled: wanted,
    staleTime: 0,
    refetchOnMount: 'always',
  });
  const offered = audiences.data?.audienceTypes.filter((type) => CHOSEN.includes(type));
  const teacher = offered?.includes(AUDIENCE.section) ?? false;
  const institutions = useInstitutions({ wanted: offered !== undefined && !teacher });
  // A teacher sends to sections of their home Institution.
  const home = (teacher && audiences.data?.institutionIds[0]) || '';
  const sections = useSectionOptions(home);

  if (!wanted) return { choices: NOTHING_TO_CHOOSE, error: null, retry: () => Promise.resolve() };
  const places = teacher ? home === '' || sections.ready : institutions.data !== undefined;
  return {
    choices:
      audiences.data && offered && places
        ? {
            audiences: offered,
            institutions: teacher
              ? []
              : institutions.data!.filter((one) => audiences.data.institutionIds.includes(one.id)),
            everyInstitution: audiences.data.allInstitutions,
            sections: sections.sections.filter((one) => audiences.data.sectionIds.includes(one.id)),
          }
        : undefined,
    error: (audiences.data ? (teacher ? sections.error : institutions.error) : audiences.error) ?? null,
    retry: () => {
      if (!audiences.data) return audiences.refetch();
      return teacher ? sections.retry() : institutions.refetch();
    },
  };
}

/** ANN-01. */
export function useSendAnnouncement() {
  return useMutation({
    mutationFn: ({ body, key }: { body: NewAnnouncement; key: string }) => announcementsApi.send(body, key),
  });
}
