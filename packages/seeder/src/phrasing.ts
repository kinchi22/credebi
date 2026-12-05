import { type Random } from './random';
import { type Phrases } from './vocabulary-types';
import { type Wording } from './ledger';

export const DEFAULT_MEMO_CHANCE = 0.6;

export function createPhraser(random: Random): (phrases: Phrases, memoChance?: number) => Wording {
  return (phrases, memoChance = DEFAULT_MEMO_CHANCE) => ({
    title: random.pick(phrases.titles),
    memo: random.chance(memoChance) ? random.pick(phrases.memos) : '',
  });
}
