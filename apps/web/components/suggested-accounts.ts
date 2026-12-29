import {
  accountsIn,
  type AccountOutput,
  type OfferedTitle,
  type Side,
} from '@repo/contracts';
import { firstSuggested } from '@repo/core/entries';
import { type Offered } from './lines-on-day';

export type Suggested = Readonly<Record<Side, readonly AccountOutput[]>>;

export const NOTHING_SUGGESTED: Suggested = { debit: [], credit: [] };

export function suggestedOn(title: OfferedTitle | undefined, offered: Offered): Suggested {
  if (title === undefined) {
    return NOTHING_SUGGESTED;
  }
  const byId = new Map(accountsIn(offered.chart).map((account) => [account.id, account]));
  const on = (side: Side): readonly AccountOutput[] => firstSuggested(title.suggested[side], (id) => byId.get(id));
  return { debit: on('debit'), credit: on('credit') };
}
