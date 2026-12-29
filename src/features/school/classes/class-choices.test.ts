import { beforeEach, describe, expect, it, vi } from 'vitest';
import { allClassChoices } from './class-choices';

const list = vi.hoisted(() => vi.fn());
vi.mock('../masters/masters-api', () => ({ schoolMastersApi: { list } }));

beforeEach(() => {
  list.mockImplementation(async (query: { type: string; classCategoryId?: string }) => {
    if (query.type === 'class-categories') {
      return [
        { id: 'cat1', name: 'Primary', code: 'P' },
        { id: 'cat2', name: 'Pre-University' },
      ];
    }
    return query.classCategoryId === 'cat1' ? [{ id: 'p6', name: 'Class 6' }] : [{ id: 'p11', name: 'PU 1' }];
  });
});

describe('every predefined class there is', () => {
  it('is read category by category, in their order', async () => {
    await expect(allClassChoices()).resolves.toEqual([
      { id: 'p6', name: 'Class 6', category: { id: 'cat1', name: 'Primary', code: 'P' } },
      { id: 'p11', name: 'PU 1', category: { id: 'cat2', name: 'Pre-University', code: '' } },
    ]);
  });
});
