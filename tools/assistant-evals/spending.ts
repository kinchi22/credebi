export type Price = {
  readonly inputPerMillion: number;
  readonly outputPerMillion: number;
};

export const PRICES: Readonly<Record<string, Price>> = {
  'claude-haiku-5-5': { inputPerMillion: 0.1, outputPerMillion: 0.5 },
  'claude-sonnet-5-6': { inputPerMillion: 2, outputPerMillion: 10 },
};

export type Tokens = {
  readonly input: number;
  readonly output: number;
};

export type Sent = {
  readonly usage: Tokens | null;
  readonly answered: number;
  readonly unknown: number;
};

export type Reservation = {
  readonly settle: (sent: Sent) => void;
};

export type Ledger = {
  readonly reserve: (inputBound: number) => Reservation | null;
  readonly spentUsd: () => number;
};

export type LedgerOptions = {
  readonly capUsd: number;
  readonly price: Price;
  readonly maxTokens: number;
  readonly attempts: number;
};

export const costUsd = ({ input, output }: Tokens, { inputPerMillion, outputPerMillion }: Price): number =>
  (input * inputPerMillion + output * outputPerMillion) / 1_000_000;

export function createLedger({ capUsd, price, maxTokens, attempts }: LedgerOptions): Ledger {
  let spent = 0;
  let reserved = 0;
  return {
    spentUsd: () => spent,
    reserve: (inputBound) => {
      const oneRequest = costUsd({ input: inputBound, output: maxTokens }, price);
      const worst = oneRequest * attempts;
      if (spent + reserved + worst >= capUsd) return null;
      reserved += worst;
      return {
        settle: ({ usage, answered, unknown }) => {
          reserved -= worst;
          const counted = usage === null ? 0 : costUsd(usage, price);
          const uncounted = Math.max(answered - (usage === null ? 0 : 1), 0) + unknown;
          spent += counted + uncounted * oneRequest;
        },
      };
    },
  };
}
