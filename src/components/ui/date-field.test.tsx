import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DateField } from './date-field';

describe('DateField', () => {
  it('opens with its value, and keeps what is in it whatever it is given afterwards', () => {
    const field = (value: string) => <DateField label="Born" value={value} onChange={() => {}} />;
    const { rerender } = render(field('2015-04-09'));
    expect(screen.getByLabelText('Born')).toHaveValue('2015-04-09');
    fireEvent.change(screen.getByLabelText('Born'), { target: { value: '2016-01-02' } });
    // A value written back would wipe a date typed in part in some browsers.
    rerender(field(''));
    expect(screen.getByLabelText('Born')).toHaveValue('2016-01-02');
  });
});
