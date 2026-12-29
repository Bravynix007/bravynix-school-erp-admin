/** A sentence with dates in it, each `DD-MM-YYYY` kept on one line: a narrow column would break one at its hyphens. */
export function WholeDates({ text }: { text: string }) {
  return text.split(/(\d{2}-\d{2}-\d{4})/).map((part, index) =>
    // The dates are the odd parts of the split.
    index % 2 === 1 ? (
      <span key={index} className="whitespace-nowrap">
        {part}
      </span>
    ) : (
      part
    ),
  );
}
