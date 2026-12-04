export type Pool = readonly [string, ...string[]];

export type Phrases = {
  readonly titles: Pool;
  readonly memos: Pool;
};

export const ADDED_GROUPS = ['savings', 'prepaid', 'housing', 'lifestyle', 'health'] as const;

export type AddedGroupKey = (typeof ADDED_GROUPS)[number];

export const ADDED_ACCOUNTS = [
  'savings',
  'emergencyFund',
  'travelFund',
  'transitCard',
  'mobileWallet',
  'rewardsCard',
  'storeCard',
  'phoneInstallment',
  'bonus',
  'interestIncome',
  'freelanceIncome',
  'diningOut',
  'cafe',
  'rent',
  'utilities',
  'phone',
  'internet',
  'clothing',
  'entertainment',
  'subscriptions',
  'gifts',
  'travel',
  'medical',
  'insurance',
  'payrollDeductions',
  'taxi',
  'bankFees',
] as const;

export type AddedAccountKey = (typeof ADDED_ACCOUNTS)[number];

export const SPEND_KINDS = [
  'groceries',
  'dining',
  'cafe',
  'transit',
  'taxi',
  'clothing',
  'entertainment',
  'health',
  'gifts',
  'household',
  'travel',
] as const;

export type SpendKind = (typeof SPEND_KINDS)[number];

export const FIXED_KINDS = [
  'openingBalances',
  'salary',
  'bonus',
  'rent',
  'utilities',
  'phone',
  'internet',
  'insurance',
  'phonePurchase',
  'phoneInstallment',
  'cardPayment',
  'savingsTransfer',
  'emergencyTransfer',
  'travelTransfer',
  'fundPull',
  'emergencyPull',
  'cashWithdrawal',
  'walletTopUp',
  'transitTopUp',
  'interest',
  'freelance',
  'refund',
  'bankFee',
] as const;

export type FixedKind = (typeof FIXED_KINDS)[number];

export type Subscriptions = {
  readonly titles: readonly [string, string, string];
  readonly memos: Pool;
};

export type Vocabulary = {
  readonly groups: Readonly<Record<AddedGroupKey, string>>;
  readonly accounts: Readonly<Record<AddedAccountKey, string>>;
  readonly subscriptions: Subscriptions;
  readonly spending: Readonly<Record<SpendKind, Phrases>>;
  readonly fixed: Readonly<Record<FixedKind, Phrases>>;
};
