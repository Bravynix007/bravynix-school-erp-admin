import { StatusChip } from '@/components/ui/status-chip';
import { PersonAvatar } from './person-avatar';

/** The first cell of a list of people: the photo, the name and, when their access is blocked, a chip that says so. */
export function PersonNameCell({
  name,
  photoFileId,
  blocked,
}: {
  name: string;
  photoFileId: string | null;
  /** The chip's words; `null` while nothing blocks them. */
  blocked: string | null;
}) {
  return (
    <span className="flex min-w-0 items-center gap-3 max-md:justify-end">
      <PersonAvatar name={name} photoFileId={photoFileId} />
      <span className="flex min-w-0 flex-wrap items-center gap-2 max-md:justify-end">
        <span className="font-medium wrap-anywhere">{name}</span>
        {blocked ? <StatusChip tone="error" label={blocked} /> : null}
      </span>
    </span>
  );
}
