import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/api-error';
import { WordsProvider } from '@/words/words';
import { WriteFailed } from './write-failed';

afterEach(() => vi.restoreAllMocks());

describe('WriteFailed', () => {
  it('brings itself into sight', () => {
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView');
    render(
      <WordsProvider>
        <WriteFailed error={new ApiError(409, 'CATEGORY_IN_USE', 'in use', 'r')} />
      </WordsProvider>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('CATEGORY_IN_USE');
    expect(scroll).toHaveBeenCalledWith({ block: 'nearest' });
  });
});
