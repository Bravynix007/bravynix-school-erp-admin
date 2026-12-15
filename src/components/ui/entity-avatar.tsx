import { useState } from 'react';
import { cn } from '@/lib/cn';

const tones = [
  'bg-primary-tint text-primary',
  'bg-info-bg text-info',
  'bg-warning-bg text-warning',
  'bg-success-bg text-success',
  'bg-neutral-bg text-neutral',
] as const;

const sizes = { sm: 'size-7 text-overline', md: 'size-8 text-caption', lg: 'size-10 text-label' } as const;

const shapes = { circle: 'rounded-full', square: 'rounded-md' } as const;

/** "Asha Rao" → "AR"; one word gives one letter. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  const first = words[0]!;
  const last = words.length > 1 ? words[words.length - 1]! : '';
  return (Array.from(first)[0]! + (last ? Array.from(last)[0]! : '')).toUpperCase();
}

/** A stable tone per name, so a person keeps one colour everywhere. */
function toneFor(name: string): string {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + (ch.codePointAt(0) ?? 0)) >>> 0;
  return tones[hash % tones.length]!;
}

/**
 * Initials in a tinted circle, or, for a school, its logo in a rounded square: `imageUrl` shows the picture and the
 * initials stay when there is none or it does not load. Shown beside the name it stands for, it is decorative; alone
 * (a seat slot) it is named for assistive technology.
 */
export function EntityAvatar({
  name,
  size = 'md',
  decorative = false,
  imageUrl,
  shape = 'circle',
  className,
}: {
  name: string;
  size?: keyof typeof sizes;
  decorative?: boolean;
  /** The public address of a picture, such as a Society's or an Institution's logo. */
  imageUrl?: string | null;
  shape?: keyof typeof shapes;
  className?: string;
}) {
  // A picture that failed to load stays failed until the address changes.
  const [failed, setFailed] = useState<string | null>(null);
  const picture = imageUrl && failed !== imageUrl ? imageUrl : null;
  return (
    <span
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : name}
      aria-hidden={decorative ? true : undefined}
      className={cn(
        'inline-flex shrink-0 items-center justify-center overflow-hidden font-semibold',
        shapes[shape],
        sizes[size],
        picture ? 'bg-surface' : toneFor(name),
        className,
      )}
    >
      {picture ? (
        // eslint-disable-next-line @next/next/no-img-element -- a static export has no image optimiser
        <img src={picture} alt="" className="size-full object-cover" onError={() => setFailed(picture)} />
      ) : (
        <span aria-hidden="true">{initialsOf(name)}</span>
      )}
    </span>
  );
}
