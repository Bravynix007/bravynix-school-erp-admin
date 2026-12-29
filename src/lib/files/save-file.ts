/** Hands a file the console has read to the browser, to be saved under `name`. */
export function saveFile(file: Blob, name: string): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // Kept for a minute: some browsers read the address well after the click, and save nothing once it is gone.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
