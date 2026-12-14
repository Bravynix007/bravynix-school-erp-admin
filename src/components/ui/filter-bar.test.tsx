import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { FilterBar, type FilterDef } from './filter-bar';

const status = (patch: Partial<FilterDef> = {}): FilterDef => ({
  key: 'status',
  label: 'Status',
  options: [{ value: '1', label: 'New' }],
  value: '1',
  onChange: vi.fn(),
  ...patch,
});

describe('FilterBar where focus goes when the control that had it disappears (WCAG 2.4.3)', () => {
  it('moves to the search box after Clear and after a chip is removed', async () => {
    render(
      <FilterBar
        searchLabel="Search Institutions"
        search="green"
        onSearchChange={vi.fn()}
        filters={[status()]}
        countLabel="1 Institution"
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.getByRole('searchbox')).toHaveFocus();
    (document.activeElement as HTMLElement).blur();
    await userEvent.click(screen.getByRole('button', { name: 'Remove filter Status: New' }));
    expect(screen.getByRole('searchbox')).toHaveFocus();
  });

  it('moves to the first filter after Clear and after a chip is removed, when there is no search box', async () => {
    const onChange = vi.fn();
    render(<FilterBar filters={[status({ onChange })]} countLabel="1 report" />);
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(onChange).toHaveBeenCalledWith('');
    expect(screen.getByRole('combobox', { name: 'Status' })).toHaveFocus();
    (document.activeElement as HTMLElement).blur();
    await userEvent.click(screen.getByRole('button', { name: 'Remove filter Status: New' }));
    expect(screen.getByRole('combobox', { name: 'Status' })).toHaveFocus();
  });

  it('offers Clear for a search alone, and clears it', async () => {
    const onSearchChange = vi.fn();
    render(
      <FilterBar
        searchLabel="Search Societies"
        search="lotus"
        onSearchChange={onSearchChange}
        filters={[status({ value: '' })]}
        countLabel="1 Society"
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(onSearchChange).toHaveBeenCalledWith('');
  });
});
