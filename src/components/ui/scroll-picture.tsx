'use client';

import { useState } from 'react';

/**
 * A picture shown in a dialog to be read. A phone screenshot is far taller than the dialog: it takes the dialog's
 * width and scrolls.
 */
export function ScrollPicture({
  src,
  alt,
  label,
  failedText,
}: {
  src: string;
  alt: string;
  /** Names the part that scrolls, for the keyboard. */
  label: string;
  /** Said instead of a picture that could not be loaded. */
  failedText: string;
}) {
  const [broken, setBroken] = useState(false);
  if (broken) return <p className="text-body">{failedText}</p>;
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className="max-h-[60dvh] overflow-y-auto rounded-md border border-line"
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- a five-minute signed address, which next/image cannot fetch */}
      <img src={src} alt={alt} onError={() => setBroken(true)} className="mx-auto max-w-full" />
    </div>
  );
}
