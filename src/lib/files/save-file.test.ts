import { afterEach, describe, expect, it, vi } from 'vitest';
import { saveFile } from './save-file';

describe('saveFile', () => {
  const { createObjectURL, revokeObjectURL } = URL;
  afterEach(() => {
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('clicks a link that downloads the file under its name, and then lets the address go', () => {
    vi.useFakeTimers();
    const made = vi.fn(() => 'blob:sample');
    const gone = vi.fn();
    Object.assign(URL, { createObjectURL: made, revokeObjectURL: gone });
    const clicked: [string, string][] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push([this.href, this.download]);
    });
    const file = new Blob(['a,b\n']);
    saveFile(file, 'students-sample.csv');
    expect(made).toHaveBeenCalledWith(file);
    expect(clicked).toEqual([['blob:sample', 'students-sample.csv']]);
    expect(gone).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(gone).toHaveBeenCalledWith('blob:sample');
  });
});
