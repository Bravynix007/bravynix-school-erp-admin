/** A whole count with Indian digit grouping: 1,24,500 (the same grouping the money uses). */
export const formatCount = (value: number): string => value.toLocaleString('en-IN');

/** A file size in the largest unit that keeps it short: 512 B, 18 KB, 1.4 MB, 2.1 GB. */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let size = bytes / 1024;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit++;
  }
  return `${size.toLocaleString('en-IN', { maximumFractionDigits: size < 10 ? 1 : 0 })} ${units[unit]!}`;
}
