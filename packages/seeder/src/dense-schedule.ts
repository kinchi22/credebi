export const CAR_MONTH = 6;
export const END_OF_MONTH = 31;

export const FIXED_KEYS = [
  'mortgage',
  'carLoan',
  'studentLoan',
  'savingsDeposit',
  'brokerageBuy',
  'retirementContribution',
  'internet',
  'phone',
  'carPurchase',
  'cardPayment',
  'propertyTax',
  'utilities',
  'insurance',
  'maintenance',
  'salary',
  'bonus',
  'indexBuy',
  'dividends',
  'savingsInterest',
  'brokerageValuation',
  'indexValuation',
  'retirementValuation',
  'carValuation',
  'homeValuation',
] as const;

export type FixedKey = (typeof FIXED_KEYS)[number];

export type Timing = {
  readonly month: number;
  readonly calendar: number;
};

type FixedEvent = {
  readonly key: FixedKey;
  readonly day: number;
  readonly when: (timing: Timing) => boolean;
};

const always = (): boolean => true;
const afterFirstMonth = ({ month }: Timing): boolean => month >= 1;
const quarterEnd = ({ calendar }: Timing): boolean => calendar % 3 === 0;

export const FIXED_SCHEDULE: readonly FixedEvent[] = [
  { key: 'mortgage', day: 1, when: always },
  { key: 'carLoan', day: 2, when: ({ month }) => month > CAR_MONTH },
  { key: 'studentLoan', day: 3, when: always },
  { key: 'savingsDeposit', day: 4, when: afterFirstMonth },
  { key: 'brokerageBuy', day: 4, when: afterFirstMonth },
  { key: 'retirementContribution', day: 4, when: afterFirstMonth },
  { key: 'internet', day: 5, when: always },
  { key: 'phone', day: 6, when: always },
  { key: 'carPurchase', day: 10, when: ({ month }) => month === CAR_MONTH },
  { key: 'cardPayment', day: 10, when: afterFirstMonth },
  { key: 'propertyTax', day: 14, when: quarterEnd },
  { key: 'utilities', day: 15, when: always },
  { key: 'insurance', day: 20, when: always },
  { key: 'maintenance', day: 21, when: always },
  { key: 'salary', day: 25, when: always },
  { key: 'bonus', day: 26, when: ({ calendar }) => calendar === 6 || calendar === 12 },
  { key: 'indexBuy', day: 27, when: quarterEnd },
  { key: 'dividends', day: 28, when: quarterEnd },
  { key: 'savingsInterest', day: 28, when: quarterEnd },
  { key: 'brokerageValuation', day: END_OF_MONTH, when: always },
  { key: 'indexValuation', day: END_OF_MONTH, when: always },
  { key: 'retirementValuation', day: END_OF_MONTH, when: always },
  { key: 'carValuation', day: END_OF_MONTH, when: ({ month }) => month > CAR_MONTH },
  { key: 'homeValuation', day: END_OF_MONTH, when: ({ calendar }) => calendar === 12 },
];

export const fixedEventsIn = (timing: Timing): readonly FixedEvent[] =>
  FIXED_SCHEDULE.filter(({ when }) => when(timing));

const CALENDAR_MONTHS = Array.from({ length: 12 }, (_, index) => index + 1);
const MONTHS_THAT_DIFFER = Array.from({ length: CAR_MONTH + 2 }, (_, index) => index);

export const MOST_FIXED_ENTRIES_PER_MONTH = Math.max(
  ...MONTHS_THAT_DIFFER.flatMap((month) =>
    CALENDAR_MONTHS.map((calendar) => fixedEventsIn({ month, calendar }).length),
  ),
);
