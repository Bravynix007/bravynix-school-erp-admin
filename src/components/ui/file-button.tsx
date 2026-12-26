'use client';

import { useRef, type Ref } from 'react';
import { Button, type ButtonProps } from './button';

/**
 * A button that asks for a file. The browser's own file control is kept out of sight and out of the tab order, and is
 * cleared after each pick, so choosing the same file again after a failure starts a new try.
 */
export function FileButton({
  accept,
  inputLabel,
  onFile,
  ...button
}: Omit<ButtonProps, 'onClick'> & {
  /** The content types the file dialog offers. */
  accept: readonly string[];
  /** Names the file control for assistive technology. */
  inputLabel: string;
  onFile: (file: File) => void;
  /** The button itself, for a screen that puts focus back on it. */
  ref?: Ref<HTMLButtonElement>;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept={accept.join(',')}
        className="sr-only"
        tabIndex={-1}
        aria-label={inputLabel}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) onFile(file);
        }}
      />
      <Button {...button} onClick={() => input.current?.click()} />
    </>
  );
}
