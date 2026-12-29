import { api, type ApiClient, type RequestOptions } from './client';
import type { PageMeta } from './envelope';
import { ApiError } from './api-error';

/** One page of a page-mode list (API design 13.1). */
export interface Page<T> {
  items: T[];
  meta: PageMeta;
}

/** Reads a page-mode list, keeping the paging meta the envelope carries. */
export async function getPage<T>(
  path: string,
  query: RequestOptions['query'],
  client: ApiClient = api,
): Promise<Page<T>> {
  const envelope = await client.request<T[]>(path, { query });
  const meta = envelope.meta;
  if (!envelope.data || !meta || !('totalItems' in meta)) {
    throw new ApiError(500, 'UNEXPECTED_RESPONSE', 'Something went wrong', envelope.requestId);
  }
  return { items: envelope.data, meta };
}

/** The most entries one page of a list holds (API design 13.1). */
export const LARGEST_PAGE = 100;

/** Every entry of a page-mode list, read a page at a time. */
export async function allPages<T>(read: (page: number) => Promise<Page<T>>): Promise<T[]> {
  const all: T[] = [];
  for (let page = 1; ; page += 1) {
    const { items, meta } = await read(page);
    all.push(...items);
    if (page >= meta.totalPages) return all;
  }
}
