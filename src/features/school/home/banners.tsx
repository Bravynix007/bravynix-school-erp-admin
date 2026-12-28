'use client';

import { useWords } from '@/words/words';
import type { HomeBanner } from './types';

/** Only a web address is opened, so a link can never run a script. */
const WEB_ADDRESS = /^https?:\/\//i;

/** The advertisements live today, side by side. One with a link opens it in a new tab. */
export function Banners({ banners }: { banners: HomeBanner[] }) {
  const t = useWords();
  return (
    <ul
      aria-label={t('webAds')}
      // Reached by keyboard so that it can be scrolled when no banner has a link.
      tabIndex={0}
      className="flex snap-x snap-mandatory gap-3 overflow-x-auto"
    >
      {banners.map((banner) => {
        const picture = (
          // eslint-disable-next-line @next/next/no-img-element -- a static export has no image optimiser
          <img
            src={banner.image.url}
            alt={t('homeBannerPicture', { title: banner.title })}
            className="aspect-[16/7] w-full rounded-xl border border-line bg-sunken object-cover"
          />
        );
        return (
          <li key={banner.id} className="w-full max-w-xl shrink-0 snap-start">
            {banner.linkUrl && WEB_ADDRESS.test(banner.linkUrl) ? (
              <a href={banner.linkUrl} target="_blank" rel="noopener noreferrer" className="block rounded-xl">
                {picture}
              </a>
            ) : (
              picture
            )}
          </li>
        );
      })}
    </ul>
  );
}
