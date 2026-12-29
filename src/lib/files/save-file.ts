/** Hands a file the console has read to the browser, to be saved under `name`. */
export function saveFile(file: Blob, name: string): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // Let go of once the browser has had the click: some read the address after it.
  window.setTimeout(() => URL.revokeObjectURL(url));
}
