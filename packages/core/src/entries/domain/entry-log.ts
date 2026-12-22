import { type EntryId, type PagedListEnd } from '@repo/contracts';

export const LOG_PAGE = 50;

export const LOG_LIMIT = 500;

export const SEARCH_LIMIT = 100;

export const SEARCH_PAGE = 50;

export const SEARCH_RESULT_LIMIT = 1000;

export type EntryLogCursor = {
  readonly enteredAt: Date;
  readonly id: EntryId;
};

export type EntryLogWindow = PageWindow<EntryLogCursor>;

export type SearchCursor = {
  readonly entryDate: string;
  readonly enteredAt: Date;
  readonly id: EntryId;
};

export type SearchWindow = PageWindow<SearchCursor>;

export const LOG_LATEST_FIRST = ['enteredAt', 'id'] as const satisfies readonly (keyof EntryLogCursor)[];

export const SEARCH_LATEST_FIRST = [
  'entryDate',
  'enteredAt',
  'id',
] as const satisfies readonly (keyof SearchCursor)[];

export function pagedListEnd(read: {
  readonly more: boolean;
  readonly shown: number;
  readonly limit: number;
}): PagedListEnd {
  if (!read.more) {
    return 'end';
  }
  return read.shown >= read.limit ? 'limit' : 'more';
}

export type PageRequest<Cursor> =
  | { readonly after?: Cursor; readonly shown?: number }
  | { readonly through: Cursor };

export type PageWindow<Cursor> =
  | { readonly after?: Cursor; readonly count: number }
  | { readonly through: Cursor; readonly count: number };

export function pageWindow<Cursor>(
  request: PageRequest<Cursor> | undefined,
  size: { readonly page: number; readonly limit: number },
): { readonly window: PageWindow<Cursor>; readonly shown: number } {
  if (request !== undefined && 'through' in request) {
    return { window: { through: request.through, count: size.limit }, shown: 0 };
  }
  const shown = request?.shown ?? 0;
  const count = Math.max(0, Math.min(size.page, size.limit - shown));
  return {
    window: { ...(request?.after === undefined ? {} : { after: request.after }), count },
    shown,
  };
}
