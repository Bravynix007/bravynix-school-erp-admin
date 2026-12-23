/**
 * Hands a download link to the browser (API design 15.3). The link answers with `Content-Disposition: attachment`
 * and a fixed type, so the browser saves the file and the console stays where it is.
 */
export function openDownload(url: string): void {
  window.location.assign(url);
}
