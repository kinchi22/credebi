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
import { createDeleteEntryTemplate } from './delete-entry-template';
import { createEditEntryTemplate } from './edit-entry-template';
import { createGetEntryTemplates } from './get-entry-templates';
import { createMoveEntryTemplate } from './move-entry-template';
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
  fixed: false,
});

const draft = (title: string, amount: number | null = 1000): AddEntryTemplateInput => ({
  title,
  memo: '',
  lines: [
    { account: FOOD, side: 'debit', amount: amount === null ? null : (amount as Money) },
    { account: CASH, side: 'credit', amount: amount === null ? null : (amount as Money) },
  ],
  repeat: null,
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
    edit: createEditEntryTemplate({ templates, accounts }),
    remove: createDeleteEntryTemplate({ templates }),
    move: createMoveEntryTemplate({ templates }),
    list: createGetEntryTemplates({ templates }),
    held,
    hold,
    templates,
    accounts,
  };
}

const idOf = (n: number): EntryTemplateId =>
  `01920000-0000-7000-8000-${String(n).padStart(12, '0')}` as EntryTemplateId;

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
      repeat: null,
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

describe('createEditEntryTemplate', () => {
  it('replaces the template whole and keeps its place in the list', async () => {
    const { add, edit, list } = setup();
    await add(ADA, draft('Lunch'));
    await add(ADA, draft('Dinner'));
    await add(ADA, draft('Snack'));

    const edited = await edit(ADA, { ...draft('Brunch', null), id: idOf(2), memo: 'weekend' });

    expect(isOk(edited)).toBe(true);
    const listed = await list(ADA);
    expect(isOk(listed) && listed.value.map((template) => template.title)).toEqual(['Lunch', 'Brunch', 'Snack']);
    expect(isOk(listed) && listed.value[1]).toEqual({
      id: idOf(2),
      title: 'Brunch',
      memo: 'weekend',
      lines: [
        { account: FOOD, side: 'debit', amount: null },
        { account: CASH, side: 'credit', amount: null },
      ],
      repeat: null,
      latestEntryDay: null,
    });
  });

  it('lets a template keep its own Title, or change only its case', async () => {
    const { add, edit, list } = setup();
    await add(ADA, draft('Lunch'));

    expect(isOk(await edit(ADA, { ...draft('Lunch', 500), id: idOf(1) }))).toBe(true);
    expect(isOk(await edit(ADA, { ...draft('LUNCH'), id: idOf(1) }))).toBe(true);

    const listed = await list(ADA);
    expect(isOk(listed) && listed.value.map((template) => template.title)).toEqual(['LUNCH']);
  });

  it('refuses a Title another template uses and changes nothing', async () => {
    const { add, edit, list } = setup();
    await add(ADA, draft('Lunch'));
    await add(ADA, draft('Dinner'));

    const refused = await edit(ADA, { ...draft(' lunch'), id: idOf(2) });

    expect(isErr(refused) && refused.error.code).toBe('NAME_TAKEN');
    const listed = await list(ADA);
    expect(isOk(listed) && listed.value.map((template) => template.title)).toEqual(['Lunch', 'Dinner']);
  });

  it('applies the rules for adding: balance, both Sides and a Title', async () => {
    const { add, edit } = setup();
    await add(ADA, draft('Lunch'));
    const unbalanced = {
      ...draft('Lunch'),
      id: idOf(1),
      lines: [
        { account: FOOD, side: 'debit' as const, amount: 1000 as Money },
        { account: CASH, side: 'credit' as const, amount: 2000 as Money },
      ],
    };

    const results = await Promise.all([
      edit(ADA, unbalanced),
      edit(ADA, { ...draft('  '), id: idOf(1) }),
      edit(ADA, { ...draft('Lunch'), id: idOf(1), lines: [{ account: FOOD, side: 'debit', amount: null }] }),
    ]);

    expect(results.map((result) => isErr(result) && result.error.code)).toEqual([
      'UNBALANCED',
      'INVALID_INPUT',
      'INVALID_INPUT',
    ]);
  });

  it('answers NOT_FOUND for a template that is gone, and for another User\'s template', async () => {
    const { add, edit, held, hold } = setup();
    hold(GRACE_ID, [account(FOOD, 'Food'), account(CASH, 'Cash')]);
    await add(ADA, draft('Lunch'));

    const gone = await edit(ADA, { ...draft('Lunch'), id: idOf(9) });
    const others = await edit(GRACE, { ...draft('Lunch'), id: idOf(1) });

    expect(isErr(gone) && gone.error.code).toBe('NOT_FOUND');
    expect(isErr(others) && others.error.code).toBe('NOT_FOUND');
    expect(held(ADA_ID)[0]?.title).toBe('Lunch');
  });

  it('saves an edit of a template holding a line with no Account, without that line', async () => {
    const { edit, templates, held } = setup();
    await templates.add(
      ADA_ID,
      {
        id: idOf(1),
        title: 'Split',
        memo: '',
        lines: [
          { account: FOOD, side: 'debit', amount: null },
          { account: null, side: 'debit', amount: null },
          { account: CASH, side: 'credit', amount: null },
        ],
        repeat: null,
      },
      ENTRY_TEMPLATE_LIMIT,
    );

    const edited = await edit(ADA, {
      id: idOf(1),
      title: 'Split',
      memo: 'kept',
      lines: [
        { account: FOOD, side: 'debit', amount: null },
        { account: CASH, side: 'credit', amount: null },
      ],
      repeat: null,
    });

    expect(isOk(edited)).toBe(true);
    expect(held(ADA_ID)[0]?.lines.map((line) => line.account)).toEqual([FOOD, CASH]);
  });

  it('saves a line naming an Account that has ended, as the chart still holds it', async () => {
    const { accounts, hold } = inMemoryAccounts();
    hold(ADA_ID, [{ ...account(FOOD, 'Food'), activeUntil: '2026-02-01', fixed: false }, account(CASH, 'Cash')]);
    const { templates, held } = inMemoryEntryTemplates();
    const add = createAddEntryTemplate({ templates, accounts, newEntryTemplateId: () => idOf(1) });
    const edit = createEditEntryTemplate({ templates, accounts });
    await add(ADA, draft('Lunch'));

    const edited = await edit(ADA, { ...draft('Lunch', 700), id: idOf(1) });

    expect(isOk(edited)).toBe(true);
    expect(held(ADA_ID)[0]?.lines[0]).toEqual({ account: FOOD, side: 'debit', amount: 700 });
  });

  it('refuses a signed-out caller and an unreadable chart', async () => {
    const { edit, templates } = setup();
    const unreadable = domainError('DEPENDENCY_UNAVAILABLE', 'The chart of accounts could not be read.');
    const { accounts } = inMemoryAccounts();
    const blind = createEditEntryTemplate({
      templates,
      accounts: { ...accounts, readChart: () => Promise.resolve(err(unreadable)) },
    });

    const signedOut = await edit(SIGNED_OUT, { ...draft('Lunch'), id: idOf(1) });

    expect(isErr(signedOut) && signedOut.error.code).toBe('UNAUTHENTICATED');
    expect(await blind(ADA, { ...draft('Lunch'), id: idOf(1) })).toEqual(err(unreadable));
  });
});

describe('createDeleteEntryTemplate', () => {
  it('deletes the template and leaves the others in their order', async () => {
    const { add, remove, list } = setup();
    await add(ADA, draft('Lunch'));
    await add(ADA, draft('Dinner'));
    await add(ADA, draft('Snack'));

    const removed = await remove(ADA, { id: idOf(2) });

    expect(isOk(removed)).toBe(true);
    const listed = await list(ADA);
    expect(isOk(listed) && listed.value.map((template) => template.title)).toEqual(['Lunch', 'Snack']);
  });

  it('answers NOT_FOUND for a template that is gone, and never deletes another User\'s', async () => {
    const { add, remove, held } = setup();
    await add(ADA, draft('Lunch'));

    const gone = await remove(ADA, { id: idOf(9) });
    const others = await remove(GRACE, { id: idOf(1) });

    expect(isErr(gone) && gone.error.code).toBe('NOT_FOUND');
    expect(isErr(others) && others.error.code).toBe('NOT_FOUND');
    expect(held(ADA_ID)).toHaveLength(1);
  });

  it('refuses a signed-out caller', async () => {
    const { remove } = setup();

    const refused = await remove(SIGNED_OUT, { id: idOf(1) });

    expect(isErr(refused) && refused.error.code).toBe('UNAUTHENTICATED');
  });
});

describe('createMoveEntryTemplate', () => {
  const titles = async (list: ReturnType<typeof setup>['list'], auth: AuthContext): Promise<string[] | undefined> => {
    const listed = await list(auth);
    return isOk(listed) ? listed.value.map((template) => template.title) : undefined;
  };

  async function withThree() {
    const kit = setup();
    await kit.add(ADA, draft('Lunch'));
    await kit.add(ADA, draft('Dinner'));
    await kit.add(ADA, draft('Snack'));
    return kit;
  }

  it('puts a template before another one, whichever way it travels', async () => {
    const { move, list } = await withThree();

    await move(ADA, { id: idOf(3), before: idOf(1) });
    expect(await titles(list, ADA)).toEqual(['Snack', 'Lunch', 'Dinner']);

    await move(ADA, { id: idOf(3), before: idOf(2) });
    expect(await titles(list, ADA)).toEqual(['Lunch', 'Snack', 'Dinner']);
  });

  it('puts a template last when it goes before nothing', async () => {
    const { move, list } = await withThree();

    const moved = await move(ADA, { id: idOf(1), before: null });

    expect(isOk(moved)).toBe(true);
    expect(await titles(list, ADA)).toEqual(['Dinner', 'Snack', 'Lunch']);
  });

  it('answers NOT_FOUND and changes nothing for a template that is gone or a neighbour that is gone', async () => {
    const { move, list } = await withThree();

    const gone = await move(ADA, { id: idOf(9), before: idOf(1) });
    const neighbour = await move(ADA, { id: idOf(1), before: idOf(9) });

    expect(isErr(gone) && gone.error.code).toBe('NOT_FOUND');
    expect(isErr(neighbour) && neighbour.error.code).toBe('NOT_FOUND');
    expect(await titles(list, ADA)).toEqual(['Lunch', 'Dinner', 'Snack']);
  });

  it('never moves another User\'s template', async () => {
    const { move, list } = await withThree();

    const others = await move(GRACE, { id: idOf(1), before: null });

    expect(isErr(others) && others.error.code).toBe('NOT_FOUND');
    expect(await titles(list, ADA)).toEqual(['Lunch', 'Dinner', 'Snack']);
  });

  it('refuses a signed-out caller', async () => {
    const { move } = setup();

    const refused = await move(SIGNED_OUT, { id: idOf(1), before: null });

    expect(isErr(refused) && refused.error.code).toBe('UNAUTHENTICATED');
  });
});
