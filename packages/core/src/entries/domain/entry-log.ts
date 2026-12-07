import { type EntryId } from '@repo/contracts';

export const LOG_PAGE = 50;

export const LOG_LIMIT = 500;

export const SEARCH_LIMIT = 100;

export type EntryLogCursor = {
  readonly enteredAt: Date;
  readonly id: EntryId;
};

export type EntryLogWindow =
  | { readonly after?: EntryLogCursor; readonly count: number }
  | { readonly through: EntryLogCursor; readonly count: number };
