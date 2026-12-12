import { describe, expect, it } from 'vitest';
import {
  domainError,
  err,
  isErr,
  isOk,
  ok,
  type AccountGroupId,
  type AccountId,
  type UserId,
} from '@repo/contracts';
import { type Chart, type StartingChartCopy, type StartingNode } from '../../accounts/domain/account';
import { type Settings } from '../../settings/domain/settings';
import { type Identity, type User } from '../domain/user';
import { type UserRepository } from '../ports/user-repository';
import { createFindOrAddUser, type FindOrAddUserDependencies } from './find-or-add-user';

const NOW = new Date('2026-09-18T12:00:00.000Z');
const SEED: Identity = { provider: 'test', subject: 'seed-empty-ko' };
const CLAIMS = {
  identity: SEED,
  profile: { email: 'seed-empty-ko@test.invalid', name: null },
};

const NODES = [
  'cashAndDeposits',
  'cash',
  'bankDeposits',
  'creditCardPayable',
  'openingBalanceEquity',
  'salary',
  'livingExpenses',
  'food',
  'transportation',
  'otherLivingExpenses',
] satisfies StartingNode[];

const copy = (language: string): StartingChartCopy =>
  Object.fromEntries(
    NODES.map((node) => [node, { name: `${node} in ${language}`, description: node }]),
  ) as StartingChartCopy;

function world() {
  const added: { user: User; chart: Chart; settings: Settings }[] = [];
  const stored = new Map<string, User>();
  const storedSettings = new Map<UserId, Settings>();
  const users: UserRepository = {
    findById: () => Promise.resolve(ok(undefined)),
    findByIdentity: (identity) =>
      Promise.resolve(ok(stored.get(`${identity.provider}:${identity.subject}`))),
    add: (user, identity, chart, settings) => {
      added.push({ user, chart, settings });
      stored.set(`${identity.provider}:${identity.subject}`, user);
      storedSettings.set(user.id, settings);
      return Promise.resolve(ok(undefined));
    },
    updateProfile: () => Promise.resolve(err(domainError('CONFLICT', 'profile touched'))),
    remove: () => Promise.resolve(ok(undefined)),
  };
  let n = 0;
  const next = (): string => String((n += 1)).padStart(4, '0');
  const dependencies: FindOrAddUserDependencies = {
    users,
    settings: {
      read: (userId) =>
        Promise.resolve(
          ok(storedSettings.get(userId) ?? { entryFormMode: 'two-line', language: 'en' }),
        ),
    },
    startingChartCopy: copy,
    newUserId: () => `01920000-0000-7000-8000-00000000${next()}` as UserId,
    newAccountId: () => `01920000-0000-7000-8000-0000a000${next()}` as AccountId,
    newAccountGroupId: () => `01920000-0000-7000-8000-0000b000${next()}` as AccountGroupId,
    now: () => NOW,
  };
  return { added, findOrAddUser: createFindOrAddUser(dependencies) };
}

describe('createFindOrAddUser', () => {
  it('adds a new User in its Language, starting on the given day, and says it created it', async () => {
    const { findOrAddUser, added } = world();

    const result = await findOrAddUser(CLAIMS, { language: 'ko', accountsStartOn: '2026-02-28' });

    expect(isOk(result) && result.value).toMatchObject({ language: 'ko', created: true });
    expect(added).toHaveLength(1);
    expect(added[0]?.settings.language).toBe('ko');
    expect(new Set(added[0]?.chart.accounts.map(({ activeFrom }) => activeFrom))).toEqual(
      new Set(['2026-02-28']),
    );
    expect(added[0]?.chart.accounts[0]?.name).toContain('in ko');
  });

  it('starts the Accounts on the day the User is created when no day is given', async () => {
    const { findOrAddUser, added } = world();

    await findOrAddUser(CLAIMS, { language: 'en' });

    expect(added[0]?.chart.accounts[0]?.activeFrom).toBe('2026-09-18');
  });

  it('finds an existing test User, adds none, leaves its profile and says it did not create it', async () => {
    const { findOrAddUser, added } = world();
    await findOrAddUser(CLAIMS, { language: 'ko' });

    const again = await findOrAddUser(CLAIMS, { language: 'en' });

    expect(isOk(again) && again.value).toMatchObject({ language: 'ko', created: false });
    expect(added).toHaveLength(1);
  });

  it('refuses a start day that is not a day, and adds nothing', async () => {
    const { findOrAddUser, added } = world();

    const result = await findOrAddUser(CLAIMS, { language: 'en', accountsStartOn: '2026-02-30' });

    expect(isErr(result) && result.error.code).toBe('INVALID_INPUT');
    expect(added).toEqual([]);
  });
});
