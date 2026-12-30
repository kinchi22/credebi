import { describe, expect, it } from 'vitest';
import { type AccountId, type EntryId, type ModelEntry, type Money } from '@repo/contracts';
import { type Account } from '../../accounts/domain/account';
import { type AliasedCard } from './model-request';
import { checkReplacements, proposedEntryOf } from './proposed-entry';

const CASH = '01920000-0000-7000-8000-00000000c001' as AccountId;
const FOOD = '01920000-0000-7000-8000-00000000c002' as AccountId;

const account = (id: AccountId, name: string): Account => ({
  id,
  accountType: 'asset',
  groupId: null,
  name,
  description: null,
  position: 0,
  activeFrom: '2026-01-01',
  activeUntil: null,
  fixed: false,
});

const entry: ModelEntry = {
  day: '2026-03-10',
  title: 'Lunch',
  memo: '',
  lines: [
    { account: 'a2', side: 'debit', amount: 9000 as Money },
    { account: 'a1', side: 'credit', amount: 9000 as Money },
  ],
};

const now = new Date('2026-03-10T12:00:00Z');

const proposed = (more: Partial<ModelEntry>, state: AliasedCard['state'] = 'open') =>
  proposedEntryOf(
    { ...entry, ...more },
    {
      accountOf: new Map([
        ['a1', CASH],
        ['a2', FOOD],
      ]),
      cardOf: new Map([['c1', { requestKey: 'card-1', state }]]),
    },
    [account(CASH, 'Cash'), account(FOOD, 'Food')],
    { id: '01920000-0000-7000-8000-000000000001' as EntryId, createdAt: now, enteredAt: now },
  );

describe('a proposed entry', () => {
  it('has a Request key of its own', () => {
    expect(proposed({})).toMatchObject({ ok: true, value: { requestKey: '01920000-0000-7000-8000-000000000001' } });
  });

  it('takes over the Request key of the open card it replaces', () => {
    expect(proposed({ replaces: 'c1' })).toMatchObject({ ok: true, value: { requestKey: 'card-1' } });
  });

  it.each([
    ['a posted card', 'c1', 'posted'],
    ['a replaced card', 'c1', 'replaced'],
    ['no card', 'c2', 'open'],
  ] as const)('is refused as invalid input when it names %s', (_, replaces, state) => {
    expect(proposed({ replaces }, state)).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } });
  });

  it('names no card that another entry of the answer names', () => {
    expect(checkReplacements([entry, entry, { ...entry, replaces: 'c1' }])).toMatchObject({ ok: true });
    expect(checkReplacements([{ ...entry, replaces: 'c1' }, { ...entry, replaces: 'c1' }])).toMatchObject({
      ok: false,
      error: { code: 'INVALID_INPUT' },
    });
  });
});
