import { type AccountKey } from './chart';
import { type Random } from './random';
import { SPEND_KINDS, type SpendKind } from './vocabulary-types';

export type Instrument =
  | 'creditCard'
  | 'rewardsCard'
  | 'storeCard'
  | 'bank'
  | 'cash'
  | 'mobileWallet'
  | 'transitCard'
  | 'travelFund';

type Weights = readonly (readonly [Instrument, number])[];

type Kind = {
  readonly weight: number;
  readonly expense: AccountKey;
  readonly range: { readonly min: number; readonly max: number };
  readonly refundable: boolean;
  readonly instruments: Weights;
};

const GENERAL: Weights = [
  ['creditCard', 38],
  ['rewardsCard', 17],
  ['storeCard', 4],
  ['bank', 14],
  ['cash', 10],
  ['mobileWallet', 17],
];

const KINDS: Readonly<Record<SpendKind, Kind>> = {
  groceries: {
    weight: 22,
    expense: 'groceries',
    range: { min: 12, max: 70 },
    refundable: true,
    instruments: GENERAL,
  },
  dining: {
    weight: 14,
    expense: 'diningOut',
    range: { min: 8, max: 55 },
    refundable: false,
    instruments: GENERAL,
  },
  cafe: {
    weight: 18,
    expense: 'cafe',
    range: { min: 3, max: 9 },
    refundable: false,
    instruments: [
      ['mobileWallet', 40],
      ['creditCard', 25],
      ['cash', 20],
      ['bank', 15],
    ],
  },
  transit: {
    weight: 14,
    expense: 'transit',
    range: { min: 2, max: 6 },
    refundable: false,
    instruments: [
      ['transitCard', 78],
      ['creditCard', 10],
      ['mobileWallet', 12],
    ],
  },
  taxi: {
    weight: 3,
    expense: 'taxi',
    range: { min: 8, max: 35 },
    refundable: false,
    instruments: [
      ['creditCard', 45],
      ['mobileWallet', 35],
      ['cash', 20],
    ],
  },
  clothing: {
    weight: 3,
    expense: 'clothing',
    range: { min: 20, max: 120 },
    refundable: true,
    instruments: [
      ['creditCard', 35],
      ['rewardsCard', 30],
      ['storeCard', 25],
      ['bank', 10],
    ],
  },
  entertainment: {
    weight: 6,
    expense: 'entertainment',
    range: { min: 8, max: 45 },
    refundable: true,
    instruments: GENERAL,
  },
  health: {
    weight: 3,
    expense: 'medical',
    range: { min: 6, max: 70 },
    refundable: false,
    instruments: [
      ['bank', 35],
      ['creditCard', 40],
      ['cash', 25],
    ],
  },
  gifts: {
    weight: 2,
    expense: 'gifts',
    range: { min: 15, max: 80 },
    refundable: false,
    instruments: [
      ['creditCard', 40],
      ['bank', 30],
      ['cash', 30],
    ],
  },
  household: {
    weight: 7,
    expense: 'household',
    range: { min: 5, max: 45 },
    refundable: true,
    instruments: GENERAL,
  },
  travel: {
    weight: 1,
    expense: 'travel',
    range: { min: 60, max: 400 },
    refundable: false,
    instruments: [
      ['travelFund', 50],
      ['rewardsCard', 30],
      ['creditCard', 20],
    ],
  },
};

export type Spending = Kind & { readonly kind: SpendKind };

export function spendingOf(random: Random): Spending {
  const kind =
    random.weighted(SPEND_KINDS.map((each) => [each, KINDS[each].weight] as const)) ?? 'groceries';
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
  readonly value: number;
  readonly balance: (key: 'bank' | 'travelFund') => number;
  readonly reserve: number;
};

export function chooseInstrument({
  random,
  kind,
  month,
  value,
  balance,
  reserve,
}: InstrumentChoice): Instrument {
  const usable = KINDS[kind].instruments.filter(([instrument]) => {
    const months = CARD_MONTHS[instrument];
    if (months !== undefined && (month < months.from || month > months.until)) {
      return false;
    }
    if (instrument === 'bank') {
      return balance('bank') >= value + reserve;
    }
    return instrument !== 'travelFund' || balance('travelFund') >= value;
  });
  return random.weighted(usable) ?? 'creditCard';
}
