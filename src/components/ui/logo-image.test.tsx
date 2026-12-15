import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LogoImage } from './logo-image';

describe('LogoImage', () => {
  it('shows the logo as a decorative picture beside the name', () => {
    const { container } = render(<LogoImage name="Sri Vidya" url="https://cdn.test/logo.png" size="lg" />);
    const image = container.querySelector('img')!;
    expect(image).toHaveAttribute('src', 'https://cdn.test/logo.png');
    expect(image).toHaveAttribute('alt', '');
    expect(image).toHaveStyle({ width: '40px', height: '40px' });
  });

  it('shows the initials when there is no logo', () => {
    const { container } = render(<LogoImage name="Sri Vidya" url={null} />);
    expect(container.querySelector('img')).toBeNull();
    expect(container).toHaveTextContent('SV');
  });

  it('falls back to the initials when the logo does not load, and tries a new address again', () => {
    const { container, rerender } = render(<LogoImage name="Sri Vidya" url="https://cdn.test/gone.png" />);
    fireEvent.error(container.querySelector('img')!);
    expect(container.querySelector('img')).toBeNull();
    expect(container).toHaveTextContent('SV');

    rerender(<LogoImage name="Sri Vidya" url="https://cdn.test/new.png" />);
    expect(container.querySelector('img')).toHaveAttribute('src', 'https://cdn.test/new.png');
  });
});
