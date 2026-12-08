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

export type EntryLogWindow =
  | { readonly after?: EntryLogCursor; readonly count: number }
  | { readonly through: EntryLogCursor; readonly count: number };

export type SearchCursor = {
  readonly entryDate: string;
  readonly createdAt: Date;
  readonly id: EntryId;
};

export type SearchWindow =
  | { readonly after?: SearchCursor; readonly count: number }
  | { readonly through: SearchCursor; readonly count: number };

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
