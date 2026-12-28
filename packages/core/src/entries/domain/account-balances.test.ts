import { describe, expect, it } from 'vitest';
import type { AccountId, Money } from '@repo/contracts';
import type { Account, Chart } from '../../accounts/domain/account';
import { accountBalances } from './account-balances';

const CASH: Account = {
  id: '01920000-0000-7000-8000-00000000c001' as AccountId,
  accountType: 'asset',
  groupId: null,
  name: 'Cash',
  description: null,
  position: 1,
  activeFrom: '2026-01-01',
  activeUntil: null,
  fixed: false,
};
const CHART: Chart = { accounts: [CASH], groups: [] };

describe('accountBalances', () => {
  it('refuses a balance no amount can hold', () => {
    const sums = [
      {
        account: CASH.id,
        debit: Number.MAX_SAFE_INTEGER as Money,
        credit: -Number.MAX_SAFE_INTEGER as Money,
      },
    ];

    const balances = accountBalances(CHART, sums);

    expect(!balances.ok && balances.error.code).toBe('INVALID_INPUT');
  });
});
