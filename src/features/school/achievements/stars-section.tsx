'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Radio } from '@/components/ui/radio';
import { Textarea } from '@/components/ui/textarea';
import { formatSchoolDate, todayIst } from '@/lib/format/date';
import { useFocusIfLost } from '@/lib/hooks/use-focus-if-lost';
import { useGuardedWrite } from '@/lib/hooks/use-one-at-a-time';
import { useWords, type Translate } from '@/words/words';
import { CardsSkeleton } from '../cards-skeleton';
import { DeactivateDialog } from '../deactivate-dialog';
import { DetailCard } from '../details';
import { ReadFailed } from '../read-failed';
import { RefreshFailed } from '../refresh-failed';
import { SaveRefused } from '../save-refused';
import { useSchoolForm } from '../use-school-form';
import { ACHIEVEMENT_ERRORS } from './errors';
import { STAR_TIERS, type Achievement, type Stars } from './types';
import { useGiveStar, useRemoveStar, useStars } from './use-achievements';

const DESCRIPTION_MAX = 500;
/** The fields a refusal can name. */
const FIELDS = new Set(['description']);
const TIERS = [
  { tier: STAR_TIERS.silver, word: 'starSilver', count: 'silver' },
  { tier: STAR_TIERS.gold, word: 'starGold', count: 'gold' },
  { tier: STAR_TIERS.platinum, word: 'starPlatinum', count: 'platinum' },
] as const;

/**
 * The stars of a student (ACH-01), with a way to give one (ACH-02) and to take back one that `personId`, the person
 * signed in, gave (ACH-03).
 */
export function StarsSection({ studentId, personId }: { studentId: string; personId: string }) {
  const stars = useStars(studentId);
  // A Try again that works goes away, and the keyboard with it. The first read moves nothing.
  const [panel, rescue] = useFocusIfLost<HTMLDivElement>();
  const [retried, setRetried] = useState(false);
  const ready = stars.data !== undefined;
  useEffect(() => {
    if (ready && retried) rescue();
  }, [ready, retried, rescue]);

  return (
    <div ref={panel} tabIndex={-1} className="flex flex-col gap-4 rounded-md">
      {stars.data ? (
        <>
          {stars.isError ? <RefreshFailed /> : null}
          <Earned studentId={studentId} personId={personId} stars={stars.data} />
          <GiveStar studentId={studentId} />
        </>
      ) : stars.isError ? (
        <ReadFailed
          error={stars.error}
          words={ACHIEVEMENT_ERRORS}
          onRetry={() => {
            setRetried(true);
            void stars.refetch();
          }}
        />
      ) : (
        <CardsSkeleton />
      )}
    </div>
  );
}

const tierName = (t: Translate, tier: number) => {
  const known = TIERS.find((one) => one.tier === tier);
  return known ? t(known.word) : null;
};

/** The day in India a star was given. */
const givenOn = (star: Achievement) => formatSchoolDate(todayIst(new Date(star.createdAt)));

function Earned({ studentId, personId, stars }: { studentId: string; personId: string; stars: Stars }) {
  const t = useWords();
  const remove = useRemoveStar(studentId);
  const attempt = useGuardedWrite();
  const [removing, setRemoving] = useState<string | null>(null);
  // The star that was taken back goes away, and with it the button that had the keyboard.
  const [list, rescue] = useFocusIfLost<HTMLDivElement>();
  const [closed, setClosed] = useState(0);
  useEffect(() => {
    if (closed > 0) rescue();
  }, [closed, rescue]);

  const close = () => {
    setRemoving(null);
    setClosed((times) => times + 1);
    remove.reset();
  };

  return (
    <DetailCard title={t('achievementsTitle')}>
      <div ref={list} tabIndex={-1} className="flex flex-col gap-3 rounded-md">
        <p aria-live="polite" className="font-semibold">
          {t('achievementsTotal', { count: stars.stars.total })}
        </p>
        <ul className="flex flex-wrap gap-2 text-caption text-ink-secondary">
          {TIERS.map((one) => (
            <li key={one.tier} className="rounded-full border border-line px-3 py-1">
              {`${t(one.word)} · ${stars.stars[one.count]}`}
            </li>
          ))}
        </ul>
        {stars.achievements.length > 0 ? (
          <ul className="flex flex-col divide-y divide-line">
            {stars.achievements.map((star) => (
              <li key={star.id} className="flex flex-col gap-1 py-3">
                <span className="text-caption text-ink-secondary">
                  {[tierName(t, star.tier), givenOn(star)].filter(Boolean).join(' · ')}
                </span>
                <span className="text-body wrap-anywhere whitespace-pre-line">{star.description}</span>
                {star.createdBy.id === personId ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    className="self-end"
                    // Each button says which star it takes back.
                    aria-label={`${t('achievementsRemove')}: ${star.description}`}
                    onClick={() => setRemoving(star.id)}
                  >
                    {t('achievementsRemove')}
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <DeactivateDialog
        open={removing !== null}
        title={t('achievementsRemoveTitle')}
        consequence={t('achievementsRemoveMessage')}
        confirmLabel={t('achievementsRemove')}
        pending={remove.isPending}
        error={remove.error}
        words={ACHIEVEMENT_ERRORS}
        onCancel={close}
        onConfirm={() => {
          if (removing) attempt((settled) => remove.mutate(removing, settled), close);
        }}
      />
    </DetailCard>
  );
}

function GiveStar({ studentId }: { studentId: string }) {
  const t = useWords();
  const give = useGiveStar(studentId);
  const attempt = useGuardedWrite();
  const [tier, setTier] = useState<number>(STAR_TIERS.silver);
  const [description, setDescription] = useState('');
  const { body, ...form } = useSchoolForm<HTMLFormElement>(give.error, ACHIEVEMENT_ERRORS);
  const written = description.trim();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!written) return;
    attempt(
      (settled) => give.mutate({ tier, description: written }, settled),
      () => setDescription(''),
    );
  };

  return (
    <DetailCard title={t('achievementsGiveTitle')}>
      <form ref={body} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <fieldset className="flex flex-wrap gap-x-6">
          <legend className="sr-only">{t('achievementsGiveTitle')}</legend>
          {TIERS.map((one) => (
            <Radio
              key={one.tier}
              name="tier"
              label={t(one.word)}
              checked={tier === one.tier}
              onChange={() => setTier(one.tier)}
            />
          ))}
        </fieldset>
        <Textarea
          label={t('achievementsDescription')}
          name="description"
          requiredMark
          rows={3}
          maxLength={DESCRIPTION_MAX}
          // What is on its way is what is sent; typing over it would be lost when it arrives.
          readOnly={give.isPending}
          value={description}
          error={form.errorOf('description')}
          onChange={(event) => {
            setDescription(event.target.value);
            form.edit('description');
          }}
        />
        <SaveRefused error={form.error} fields={FIELDS} words={ACHIEVEMENT_ERRORS} />
        {/* Stays in the tab order while empty, so the keyboard is not thrown to the page after a star is given. */}
        <Button type="submit" className="self-start" aria-disabled={!written} loading={give.isPending}>
          {t('achievementsGive')}
        </Button>
      </form>
    </DetailCard>
  );
}
