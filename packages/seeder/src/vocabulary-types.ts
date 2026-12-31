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
  'gym',
] as const;

export type FixedKind = (typeof FIXED_KINDS)[number];

export const EDGE_TEXT_KEYS = [
  'wallet',
  'income',
  'spending',
  'leapPay',
  'leapLunchBefore',
  'leapLunch',
  'leapBonus',
  'leapLunchAfter',
  'leapMemo',
  'nonLeapBefore',
  'nonLeapAfter',
  'monthEnd',
  'monthStart',
  'yearEnd',
  'yearStart',
  'scheduleWallet',
  'scheduleSpending',
  'backdatedOpening',
  'backdatedBill',
  'futureBill',
  'laterBill',
  'scheduledMemo',
  'tips',
  'splitCard',
  'deductions',
  'splitDinner',
  'splitPay',
  'splitMemo',
  'correctedBill',
  'movedBill',
  'chainBill',
  'correctedMemo',
  'deletedBill',
  'keptBill',
  'deletedPay',
  'deposit',
  'trialSpending',
  'depositOpened',
  'trialBill',
  'trialLastBill',
  'depositClosed',
  'zeroAccount',
  'overdrawnAccount',
  'overpaidCard',
  'zeroFunded',
  'zeroSpent',
  'overdraft',
  'overpay',
  'spendOnly',
  'overIncome',
  'belowIncome',
  'overSpending',
  'belowSpending',
  'overIncomeEntry',
  'belowIncomeEntry',
  'overSpendingEntry',
  'belowSpendingEntry',
  'coffee',
  'coffeeLower',
  'coffeeNearMiss',
  'orderedSpending',
  'orderFirst',
  'orderMiddle',
  'orderLast',
  'correctedOrderSpending',
  'correctedOrderEarly',
  'correctedOrderLate',
  'correctedOrderMoved',
  'emptyExpenseGroup',
  'emptyAssetGroup',
  'filledGroup',
  'groupedSpending',
  'looseSpending',
  'looseAsset',
  'groupedBill',
  'looseBill',
  'fundedLoose',
  'longUnit',
  'longMemoUnit',
  'word',
  'reserve',
  'loan',
  'rareSpending',
  'reserveFunded',
  'loanTaken',
  'loanRepaid',
  'reserveSpent',
  'vault',
  'windfall',
  'smallSpending',
  'windfallFirst',
  'windfallSecond',
  'smallest',
  'tplBlankTitle',
  'tplBlankMemo',
  'tplHalfTitle',
  'tplEndedAccount',
  'tplEndedBill',
  'tplEndedTitle',
  'tplRemovedAccount',
  'tplRemovedTitle',
  'tplSplitTitle',
  'tplSplitMemo',
  'tplSplitTips',
  'tplSplitCard',
  'tplLimitTitle',
  'rcLastDayTitle',
  'rcDayThirtyTitle',
  'rcDayThirtyOneTitle',
  'rcLeapFirstTitle',
  'rcLeapSecondTitle',
  'rcLeapAgainTitle',
  'rcWeekendAfterTitle',
  'rcWeekendBeforeTitle',
  'rcMissedTitle',
  'rcByHandTitle',
  'rcAheadTitle',
  'budgetPassedAccount',
  'budgetPassedBill',
  'budgetKeptAccount',
  'budgetKeptBill',
  'unplannedAccount',
  'unplannedBill',
  'refundedAccount',
  'refundedBill',
  'refund',
  'endedBudgetAccount',
  'endedBudgetBill',
  'endedBudgetLastBill',
  'unbudgetedSpendingAccount',
  'unbudgetedMarchBill',
  'unbudgetedAprilBill',
  'unbudgetedEndedAccount',
  'unbudgetedJuneBill',
  'lossPayAccount',
  'lossPay',
  'lossRentAccount',
  'lossRent',
  'splitGroup',
  'fixedSpending',
  'variableSpending',
  'looseFixedSpending',
  'fixedBill',
  'variableBill',
  'looseFixedBill',
  'looseFixedRefund',
  'breakGroup',
  'breakHome',
  'breakDeposit',
  'breakRainyDay',
  'breakTravel',
  'breakJar',
  'breakMortgage',
  'breakTenantDeposit',
  'breakCard',
  'breakInstalments',
  'breakFriendLoan',
  'breakOpening',
  'trendPayAccount',
  'trendPay',
  'trendCostAccount',
  'trendBill',
] as const;

export type EdgeTextKey = (typeof EDGE_TEXT_KEYS)[number];

export const DENSE_GROUPS = ['savings', 'investments', 'property', 'loans', 'bills', 'lifestyle'] as const;

export type DenseGroupKey = (typeof DENSE_GROUPS)[number];

export const DENSE_ACCOUNTS = [
  'savings',
  'emergencyFund',
  'brokerage',
  'indexFunds',
  'retirement',
  'home',
  'car',
  'mortgage',
  'carLoan',
  'studentLoan',
  'unrealized',
  'dividendIncome',
  'interestIncome',
  'bonus',
  'mortgageInterest',
  'carLoanInterest',
  'studentLoanInterest',
  'propertyTax',
  'utilities',
  'internet',
  'phone',
  'insurance',
  'maintenance',
] as const;

export type DenseAccountKey = (typeof DENSE_ACCOUNTS)[number];

export const DENSE_EVENTS = [
  'mortgage',
  'carLoan',
  'studentLoan',
  'carPurchase',
  'brokerageBuy',
  'indexBuy',
  'retirementContribution',
  'brokerageValuation',
  'indexValuation',
  'retirementValuation',
  'homeValuation',
  'carValuation',
  'dividends',
  'propertyTax',
  'maintenance',
] as const;

export type DenseEventKey = (typeof DENSE_EVENTS)[number];

export type DenseText = {
  readonly groups: Readonly<Record<DenseGroupKey, string>>;
  readonly accounts: Readonly<Record<DenseAccountKey, string>>;
  readonly labels: Readonly<Record<SpendKind, string>>;
  readonly events: Readonly<Record<DenseEventKey, { readonly title: string; readonly memo: string }>>;
};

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
  readonly edge: Readonly<Record<EdgeTextKey, string>>;
  readonly dense: DenseText;
};
