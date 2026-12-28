import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { setLanguage } from './language';
import { useWords, WordsProvider } from './words';

function Probe() {
  const t = useWords();
  return (
    <>
      <p>{t('sendCode')}</p>
      <p>{t('errorOtpInvalid', { count: 2 })}</p>
    </>
  );
}

describe('WordsProvider', () => {
  beforeEach(() => act(() => setLanguage('en')));

  it("says it in the person's language, as the app does, and marks the page with it", async () => {
    const { unmount } = render(
      <WordsProvider>
        <Probe />
      </WordsProvider>,
    );
    expect(screen.getByText('Send code')).toBeInTheDocument();

    act(() => setLanguage('hi'));
    expect(await screen.findByText('कोड भेजें')).toBeInTheDocument();
    expect(screen.getByText('गलत कोड। 2 कोशिशें बाकी हैं।')).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('hi');

    unmount();
    expect(document.documentElement.lang).toBe('en');
  });

  it('is English outside it', () => {
    act(() => setLanguage('kn'));
    render(<Probe />);
    expect(screen.getByText('Send code')).toBeInTheDocument();
  });
});
