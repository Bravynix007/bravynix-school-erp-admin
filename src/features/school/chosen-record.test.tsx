import { render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ChosenRecord } from './chosen-record';

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

/** A page that holds something of the record it opened with, as a form or a dialog does. */
function Held({ id }: { id: string }) {
  const [opened] = useState(id);
  return <p>opened {opened}</p>;
}

const tree = () => <ChosenRecord notFound="Not found">{(id) => <Held id={id} />}</ChosenRecord>;

describe('the record the address names', () => {
  it('starts its page afresh for another record', () => {
    window.history.replaceState(null, '', '/school/x?id=a');
    const { rerender } = render(tree());
    expect(screen.getByText('opened a')).toBeInTheDocument();

    window.history.replaceState(null, '', '/school/x?id=b');
    rerender(tree());

    expect(screen.getByText('opened b')).toBeInTheDocument();
  });

  it('says so of an address that names none', () => {
    window.history.replaceState(null, '', '/school/x');
    render(tree());

    expect(screen.getByText('Not found')).toBeInTheDocument();
  });
});
