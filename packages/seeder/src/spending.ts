import { type AccountKey } from './chart';
import { type Choice, type Choices, type Random } from './random';
import { type SpendKind } from './vocabulary-types';

export type Instrument =
  | 'creditCardPayable'
  | 'rewardsCard'
  | 'storeCard'
  | 'bankDeposits'
  | 'cash'
  | 'mobileWallet'
  | 'transitCard'
  | 'travelFund';

type Kind = {
  readonly expense: AccountKey;
  readonly range: { readonly min: number; readonly max: number };
  readonly refundable: boolean;
  readonly creditCard: number;
  readonly instruments: readonly Choice<Instrument>[];
};

const GENERAL: readonly Choice<Instrument>[] = [
  ['rewardsCard', 17],
  ['storeCard', 4],
  ['bankDeposits', 14],
  ['cash', 10],
  ['mobileWallet', 17],
];

const KINDS: Readonly<Record<SpendKind, Kind>> = {
  groceries: {
    expense: 'food',
    range: { min: 12, max: 70 },
    refundable: true,
    creditCard: 38,
    instruments: GENERAL,
  },
  dining: {
    expense: 'diningOut',
    range: { min: 8, max: 55 },
    refundable: false,
    creditCard: 38,
    instruments: GENERAL,
  },
  cafe: {
    expense: 'cafe',
    range: { min: 3, max: 9 },
    refundable: false,
    creditCard: 25,
    instruments: [
      ['mobileWallet', 40],
      ['cash', 20],
      ['bankDeposits', 15],
    ],
  },
  transit: {
    expense: 'transportation',
    range: { min: 2, max: 6 },
    refundable: false,
    creditCard: 10,
    instruments: [
      ['transitCard', 78],
      ['mobileWallet', 12],
    ],
  },
  taxi: {
    expense: 'taxi',
    range: { min: 8, max: 35 },
    refundable: false,
    creditCard: 45,
    instruments: [
      ['mobileWallet', 35],
      ['cash', 20],
    ],
  },
  clothing: {
    expense: 'clothing',
    range: { min: 20, max: 120 },
    refundable: true,
    creditCard: 35,
    instruments: [
      ['rewardsCard', 30],
      ['storeCard', 25],
      ['bankDeposits', 10],
    ],
  },
  entertainment: {
    expense: 'entertainment',
    range: { min: 8, max: 45 },
    refundable: true,
    creditCard: 38,
    instruments: GENERAL,
  },
  health: {
    expense: 'medical',
    range: { min: 6, max: 70 },
    refundable: false,
    creditCard: 40,
    instruments: [
      ['bankDeposits', 35],
      ['cash', 25],
    ],
  },
  gifts: {
    expense: 'gifts',
    range: { min: 15, max: 80 },
    refundable: false,
    creditCard: 40,
    instruments: [
      ['bankDeposits', 30],
      ['cash', 30],
    ],
  },
  household: {
    expense: 'otherLivingExpenses',
    range: { min: 5, max: 45 },
    refundable: true,
    creditCard: 38,
    instruments: GENERAL,
  },
  travel: {
    expense: 'travel',
    range: { min: 60, max: 400 },
    refundable: false,
    creditCard: 20,
    instruments: [
      ['travelFund', 50],
      ['rewardsCard', 30],
    ],
  },
};

const KIND_WEIGHTS: Choices<SpendKind> = [
  ['groceries', 22],
  ['dining', 14],
  ['cafe', 18],
  ['transit', 14],
  ['taxi', 3],
  ['clothing', 3],
  ['entertainment', 6],
  ['health', 3],
  ['gifts', 2],
  ['household', 7],
  ['travel', 1],
];

export type Spending = Kind & { readonly kind: SpendKind };

export function spendingOf(random: Random): Spending {
  const kind = random.weighted(KIND_WEIGHTS);
  return { kind, ...KINDS[kind] };
}

const CARD_MONTHS: Readonly<Partial<Record<Instrument, { readonly from: number; readonly until: number }>>> =
  {
    rewardsCard: { from: 8, until: Infinity },
    storeCard: { from: 0, until: 11 },
  };

export type InstrumentChoice = {
  readonly random: Random;
  readonly kind: SpendKind;
  readonly month: number;
  readonly canPay: (instrument: 'bankDeposits' | 'travelFund') => boolean;
};

export function chooseInstrument({ random, kind, month, canPay }: InstrumentChoice): Instrument {
  const { creditCard, instruments } = KINDS[kind];
  const usable = instruments.filter(([instrument]) => {
    const months = CARD_MONTHS[instrument];
    if (months !== undefined && (month < months.from || month > months.until)) {
      return false;
    }
    return instrument !== 'bankDeposits' && instrument !== 'travelFund' ? true : canPay(instrument);
  });
  return random.weighted([['creditCardPayable', creditCard], ...usable]);
}
