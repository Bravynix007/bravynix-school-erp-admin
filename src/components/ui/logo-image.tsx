'use client';

import Image from 'next/image';
import { useState } from 'react';
import { cn } from '@/lib/cn';
import { EntityAvatar } from './entity-avatar';

/** The pixel sizes of `EntityAvatar`, so a logo and its stand-in take the same room. */
const sizes = { sm: 28, md: 32, lg: 40 } as const;

/**
 * A Society's or an Institution's logo, from its public address (API design 15.2). With no logo, or one that does not
 * load, the initials of `name` stand in its place, as a person's avatar does. Shown beside the name, so decorative.
 */
export function LogoImage({
  name,
  url,
  size = 'md',
  className,
}: {
  name: string;
  url: string | null;
  size?: keyof typeof sizes;
  className?: string;
}) {
  // A new address is a new picture, which may load where the last one failed.
  const [failed, setFailed] = useState<string | null>(null);
  if (url === null || failed === url) {
    return <EntityAvatar name={name} size={size} decorative className={className} />;
  }
  return (
    <Image
      src={url}
      alt=""
      width={sizes[size]}
      height={sizes[size]}
      // A public address from the store: the static export has no image server to resize it.
      unoptimized
      onError={() => setFailed(url)}
      className={cn('shrink-0 rounded-md border border-line-subtle bg-surface object-contain', className)}
      style={{ width: sizes[size], height: sizes[size] }}
    />
  );
}
