'use client';

import { EntityAvatar } from '@/components/ui/entity-avatar';
import { useFileLink } from '@/lib/files/use-file-link';

/** A person's photo beside their name, or their initials without one. */
export function PersonAvatar({
  name,
  photoFileId,
  size,
  className,
}: {
  name: string;
  photoFileId: string | null;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  return (
    <EntityAvatar
      name={name}
      imageUrl={useFileLink(photoFileId)}
      size={size}
      className={className}
      decorative
    />
  );
}
