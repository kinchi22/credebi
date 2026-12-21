import { describe, expect, it } from 'vitest';
import {
  domainError,
  err,
  isErr,
  isOk,
  type AccountId,
  type AddEntryTemplateInput,
  type EntryTemplateId,
  type Money,
  type UserId,
} from '@repo/contracts';
import { inMemoryAccounts } from '../../accounts/application/in-memory-accounts';
import { type Account } from '../../accounts/domain/account';
import { SIGNED_OUT, type AuthContext } from '../../auth/domain/auth-context';
import { ENTRY_TEMPLATE_LIMIT } from '../domain/entry-template';
import { createAddEntryTemplate } from './add-entry-template';
import { createGetEntryTemplates } from './get-entry-templates';
import { inMemoryEntryTemplates } from './in-memory-entry-templates';

const ADA_ID = '01920000-0000-7000-8000-0000000000a1' as UserId;
const GRACE_ID = '01920000-0000-7000-8000-0000000000a2' as UserId;
const ADA: AuthContext = { userId: ADA_ID };
const GRACE: AuthContext = { userId: GRACE_ID };

const FOOD = '01920000-0000-7000-8000-000000000001' as AccountId;
const CASH = '01920000-0000-7000-8000-000000000002' as AccountId;

const account = (id: AccountId, name: string): Account => ({
  id,
  accountType: 'asset',
  groupId: null,
  name,
  description: null,
  position: 0,
  activeFrom: '2026-01-01',
  activeUntil: null,
});

const draft = (title: string, amount: number | null = 1000): AddEntryTemplateInput => ({
  title,
  memo: '',
  lines: [
    { account: FOOD, side: 'debit', amount: amount === null ? null : (amount as Money) },
    { account: CASH, side: 'credit', amount: amount === null ? null : (amount as Money) },
  ],
});

function setup() {
  const { accounts, hold } = inMemoryAccounts();
  hold(ADA_ID, [account(FOOD, 'Food'), account(CASH, 'Cash')]);
  hold(GRACE_ID, []);
  const { templates, held } = inMemoryEntryTemplates();
  let issued = 0;
  const newEntryTemplateId = (): EntryTemplateId =>
    `01920000-0000-7000-8000-${String(++issued).padStart(12, '0')}` as EntryTemplateId;
  return {
    add: createAddEntryTemplate({ templates, accounts, newEntryTemplateId }),
    list: createGetEntryTemplates({ templates }),
    held,
  };
}

describe('createAddEntryTemplate', () => {
  it('adds a template last in the User\'s list, each with its own id', async () => {
    const { add, list } = setup();

    await add(ADA, draft('Lunch'));
    await add(ADA, draft('Dinner', null));

    const listed = await list(ADA);
    expect(isOk(listed) && listed.value.map((template) => template.title)).toEqual(['Lunch', 'Dinner']);
    expect(isOk(listed) && new Set(listed.value.map((template) => template.id)).size).toBe(2);
    expect(isOk(listed) && listed.value[1]?.lines.map((line) => line.amount)).toEqual([null, null]);
  });

  it('refuses a Title already used, ignoring case and surrounding spaces, and adds nothing', async () => {
    const { add, held } = setup();
    await add(ADA, draft('Lunch'));

    const refused = await add(ADA, draft('  LUNCH '));

    expect(refused).toEqual(err(domainError('NAME_TAKEN', 'Another frequent entry is titled "LUNCH".')));
    expect(held(ADA_ID)).toHaveLength(1);
  });

  it('lets two Users hold the same Title in one store, each seeing only their own', async () => {
    const { accounts, hold } = inMemoryAccounts();
    hold(ADA_ID, [account(FOOD, 'Food'), account(CASH, 'Cash')]);
    hold(GRACE_ID, [account(FOOD, 'Food'), account(CASH, 'Cash')]);
    const { templates } = inMemoryEntryTemplates();
    let issued = 0;
    const add = createAddEntryTemplate({
      templates,
      accounts,
      newEntryTemplateId: () => `01920000-0000-7000-8000-${String(++issued).padStart(12, '0')}` as EntryTemplateId,
    });
    const list = createGetEntryTemplates({ templates });

    expect(isOk(await add(ADA, draft('Lunch')))).toBe(true);
    expect(isOk(await add(GRACE, draft('lunch')))).toBe(true);

    const adas = await list(ADA);
    const graces = await list(GRACE);
    expect(isOk(adas) && adas.value.map((template) => template.title)).toEqual(['Lunch']);
    expect(isOk(graces) && graces.value.map((template) => template.title)).toEqual(['lunch']);
  });

  it('refuses the template after the limit with a reason of its own', async () => {
    const { add, held } = setup();
    for (let n = 0; n < ENTRY_TEMPLATE_LIMIT; n++) {
      expect(isOk(await add(ADA, draft(`Title ${String(n)}`)))).toBe(true);
    }

    const refused = await add(ADA, draft('One too many'));

    expect(refused).toEqual(err(domainError('LIMIT_REACHED', 'At most 50 frequent entries can be kept.')));
    expect(held(ADA_ID)).toHaveLength(ENTRY_TEMPLATE_LIMIT);
  });

  it('refuses a line naming an Account the User\'s chart does not hold, a removed one included', async () => {
    const { add, held } = setup();

    const refused = await add(GRACE, draft('Lunch'));

    expect(refused).toEqual(
      err(domainError('INVALID_INPUT', `Account "${FOOD}" is not in the User's chart of accounts.`)),
    );
    expect(held(GRACE_ID)).toHaveLength(0);
  });

  it('refuses a signed-out caller', async () => {
    const { add } = setup();

    const refused = await add(SIGNED_OUT, draft('Lunch'));

    expect(isErr(refused) && refused.error.code).toBe('UNAUTHENTICATED');
  });

  it('refuses an unbalanced template without storing it', async () => {
    const { add, held } = setup();
    const unbalanced: AddEntryTemplateInput = {
      title: 'Off',
      memo: '',
      lines: [
        { account: FOOD, side: 'debit', amount: 1000 as Money },
        { account: CASH, side: 'credit', amount: 2000 as Money },
      ],
    };

    const refused = await add(ADA, unbalanced);

    expect(isErr(refused) && refused.error.code).toBe('UNBALANCED');
    expect(held(ADA_ID)).toHaveLength(0);
  });
});

describe('createAddEntryTemplate when the chart cannot be read', () => {
  it('answers the failure and keeps nothing', async () => {
    const { accounts } = inMemoryAccounts();
    const unreadable = domainError('DEPENDENCY_UNAVAILABLE', 'The chart of accounts could not be read.');
    const { templates, held } = inMemoryEntryTemplates();
    const add = createAddEntryTemplate({
      templates,
      accounts: { ...accounts, readChart: () => Promise.resolve(err(unreadable)) },
      newEntryTemplateId: () => '01920000-0000-7000-8000-0000000000f1' as EntryTemplateId,
    });

    expect(await add(ADA, draft('Lunch'))).toEqual(err(unreadable));
    expect(held(ADA_ID)).toHaveLength(0);
  });
});

describe('createGetEntryTemplates', () => {
  it('lists only the signed-in User\'s templates', async () => {
    const { add, list } = setup();
    await add(ADA, draft('Lunch'));

    const graces = await list(GRACE);

    expect(isOk(graces) && graces.value).toEqual([]);
  });

  it('refuses a signed-out caller', async () => {
    const { list } = setup();

    const refused = await list(SIGNED_OUT);

    expect(isErr(refused) && refused.error.code).toBe('UNAUTHENTICATED');
  });
});
