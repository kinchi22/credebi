import { leavesTo } from './link-click';

export type Place = {
  readonly url: string;
  readonly index: number | undefined;
};

export type PoppedEntry =
  | { readonly answer: 'pass' }
  | { readonly answer: 'return'; readonly moved: number }
  | { readonly answer: 'ask'; readonly moved: number };

const PASS: PoppedEntry = { answer: 'pass' };

export function poppedEntry(
  returning: number | undefined,
  held: Place | undefined,
  here: Place,
  holds: boolean,
): PoppedEntry {
  if (returning !== undefined) {
    return { answer: 'ask', moved: returning };
  }
  if (!holds || held?.index === undefined || here.index === undefined || !leavesTo(held.url, here.url)) {
    return PASS;
  }
  return { answer: 'return', moved: here.index - held.index };
}

export const leftWhileSaving = (askedToLeave: boolean, startedAt: string, now: string): boolean =>
  askedToLeave || leavesTo(startedAt, now);
