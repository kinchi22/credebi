import {
  type AccountId,
  type AccountType,
  type AssistantConversationInput,
  type AssistantPage,
  type CardState,
  type ConversationTurn,
  type ModelAnswer,
  type Money,
  type Side,
} from '@repo/contracts';
import { type Account } from '../../accounts/domain/account';
import { isActiveOn } from '../../accounts/domain/active-period';
import { firstSuggested, offeredTitles, type TitledEntry } from '../../entries/domain/offered-titles';
import { titleKey } from '../../entries/domain/title-match';

export type ModelAccount = {
  readonly alias: string;
  readonly name: string;
  readonly description: string | null;
  readonly accountType: AccountType;
};

export type ModelLine = {
  readonly account: string | null;
  readonly side: Side;
  readonly amount: Money;
};

export type ModelCard = {
  readonly from: 'card';
  readonly card: string;
  readonly state: CardState;
  readonly day: string;
  readonly title: string;
  readonly memo: string;
  readonly lines: readonly ModelLine[];
};

export type ModelScreen = {
  readonly from: 'screen';
  readonly text: string;
  readonly accounts: readonly (string | null)[];
  readonly pages: readonly AssistantPage[];
};

export type ModelTurn =
  | { readonly from: 'user'; readonly text: string }
  | { readonly from: 'assistant'; readonly text: string }
  | ModelCard
  | ModelScreen;

export type SuggestedByTitle = {
  readonly title: string;
  readonly debit: readonly string[];
  readonly credit: readonly string[];
};

export type ModelRequest = {
  readonly today: string;
  readonly accounts: readonly ModelAccount[];
  readonly suggested: readonly SuggestedByTitle[];
  readonly turns: readonly ModelTurn[];
};

export type RefusedAnswer = {
  readonly answer: ModelAnswer;
  readonly reason: string;
};

export type RefusedTry = {
  readonly answer: unknown;
  readonly reason: string;
};

type ProposedTurn = Extract<ConversationTurn, { readonly kind: 'proposed' }>;

export type AliasedCard = Pick<ProposedTurn, 'requestKey' | 'state' | 'day' | 'title' | 'memo' | 'lines'>;

export type AliasedRequest = {
  readonly request: ModelRequest;
  readonly accountOf: ReadonlyMap<string, AccountId>;
  readonly cardOf: ReadonlyMap<string, AliasedCard>;
};

type Aliases = ReadonlyMap<AccountId, string>;

const cardAlias = (ordinal: number): string => `c${String(ordinal)}`;

const proposedIn = (turns: readonly ConversationTurn[]) => turns.filter((turn) => turn.kind === 'proposed');

function modelTurns(turns: readonly ConversationTurn[], aliases: Aliases): readonly ModelTurn[] {
  let cards = 0;
  return turns.map((turn): ModelTurn => {
    switch (turn.kind) {
      case 'said':
        return { from: 'user', text: turn.text };
      case 'answered':
        return { from: 'assistant', text: turn.text };
      case 'shown':
        return {
          from: 'screen',
          text: turn.text,
          accounts: turn.accounts.map((account) => aliases.get(account) ?? null),
          pages: turn.pages,
        };
      case 'proposed':
        cards += 1;
        return {
          from: 'card',
          card: cardAlias(cards),
          state: turn.state,
          day: turn.day,
          title: turn.title,
          memo: turn.memo,
          lines: turn.lines.map(({ account, side, amount }) => ({ account: aliases.get(account) ?? null, side, amount })),
        };
    }
  });
}

function suggestedIn(message: string, titled: readonly TitledEntry[], aliases: Aliases): readonly SuggestedByTitle[] {
  const said = titleKey(message);
  const aliased = (ids: readonly AccountId[]): readonly string[] => firstSuggested(ids, (id) => aliases.get(id));
  return offeredTitles(titled)
    .filter(({ title }) => said.includes(titleKey(title)))
    .map(({ title, suggested }) => ({ title, debit: aliased(suggested.debit), credit: aliased(suggested.credit) }));
}

export function modelRequestOf(
  { today, turns }: AssistantConversationInput,
  accounts: readonly Account[],
  titled: readonly TitledEntry[],
): AliasedRequest {
  const offered = accounts
    .filter((account) => isActiveOn(account, today))
    .map((account, index) => ({ account, alias: `a${String(index + 1)}` }));
  const aliases: Aliases = new Map(offered.map(({ account, alias }) => [account.id, alias]));
  const latest = turns.findLast((turn) => turn.kind === 'said');
  return {
    accountOf: new Map(offered.map(({ account, alias }) => [alias, account.id])),
    cardOf: new Map(proposedIn(turns).map((turn, index) => [cardAlias(index + 1), turn])),
    request: {
      today,
      accounts: offered.map(({ account: { name, description, accountType }, alias }) => ({
        alias,
        name,
        description,
        accountType,
      })),
      suggested: suggestedIn(latest?.text ?? '', titled, aliases),
      turns: modelTurns(turns, aliases),
    },
  };
}
