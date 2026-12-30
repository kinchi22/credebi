import { describe, expect, it } from 'vitest';
import { ASSISTANT_LIMITS, type AccountId } from '@repo/contracts';
import { type Account } from '../../accounts/domain/account';
import { generatedScreenOf } from './generated-screen';

const CASH = '01920000-0000-7000-8000-00000000c001' as AccountId;
const BANK = '01920000-0000-7000-8000-00000000c002' as AccountId;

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

const CHART = [account(CASH, 'Cash'), account(BANK, 'Bank')];
const ALIASES = new Map(
  ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7'].map((alias, index) => [alias, index % 2 === 0 ? CASH : BANK]),
);

const stack = (id: string, ...children: string[]) => ({ id, component: 'Stack', children });
const say = (id = 'say', text = 'How did you pay?') => ({ id, component: 'Say', text });
const choice = (more: object = {}) => ({
  id: 'pick',
  component: 'AccountChoice',
  label: 'Paid with',
  options: ['a1', 'a2'],
  value: { '@path': '/account' },
  onChoose: { event: { name: 'choose_account', context: { account: { '@path': '/account' } } } },
  ...more,
});
const link = (page = 'settings') => ({ id: 'go', component: 'PageLink', page });

const read = (...components: unknown[]) => generatedScreenOf(components, ALIASES, CHART);

const reasonFor = (...components: unknown[]): string => {
  const screen = read(...components);
  return screen.ok ? '' : screen.error.message;
};

const picking = (more: object) => [stack('root', 'pick'), choice(more)];

describe('a generated screen', () => {
  it('holds each component, with the Account every option stands for and its name', () => {
    const screen = read(stack('root', 'say', 'pick', 'go'), say(), choice(), link());

    expect(screen).toEqual({
      ok: true,
      value: [
        stack('root', 'say', 'pick', 'go'),
        say(),
        choice({
          options: [
            { account: CASH, accountName: 'Cash' },
            { account: BANK, accountName: 'Bank' },
          ],
        }),
        link(),
      ],
    });
  });

  it('takes a stack inside a stack, and 6 Accounts to choose from', () => {
    const six = choice({ options: ['a1', 'a2', 'a3', 'a4', 'a5', 'a6'] });

    expect(read(stack('root', 'more'), stack('more', 'pick'), six).ok).toBe(true);
  });

  it.each([
    'entries',
    'entry_search',
    'income_statement',
    'budget',
    'assets_and_liabilities',
    'assets_and_liabilities_trend',
    'assistant',
    'settings',
    'contact',
  ])('links to %s', (page) => {
    expect(read(stack('root', 'go'), link(page)).ok).toBe(true);
  });

  it.each([
    ['an unknown component', [stack('root', 'say'), { ...say(), component: 'Banner' }], 'component'],
    ['an unknown property', [stack('root', 'say'), { ...say(), tone: 'loud' }], 'tone'],
    ['an unknown property of a binding', picking({ value: { '@path': '/account', fallback: 'a1' } }), 'fallback'],
    ['an unknown action', picking({ onChoose: { event: { name: 'post', context: { account: { '@path': '/account' } } } } }), 'name'],
    ['an unknown Account', picking({ options: ['a1', 'a9'] }), 'a9'],
    ['an Account by its id', picking({ options: ['a1', BANK] }), BANK],
    ['a page outside the list', [stack('root', 'go'), link('privacy')], 'page'],
    ['no root', [say()], 'root'],
    ['a missing child', [stack('root', 'say', 'gone'), say()], 'gone'],
    ['a stack that holds itself', [stack('root', 'root')], 'cycle'],
    ['two stacks that hold each other', [stack('root', 'a'), stack('a', 'b'), stack('b', 'a')], 'cycle'],
    ['a component placed twice', [stack('root', 'say', 'say'), say()], 'more than once'],
    ['an unreachable component', [stack('root', 'say'), say(), say('lost')], 'lost'],
    ['a repeated id', [stack('root', 'say'), say(), say()], 'repeated'],
    ['too few options', picking({ options: ['a1'] }), 'options'],
    ['too many options', picking({ options: ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7'] }), 'options'],
    ['the same option twice', picking({ options: ['a1', 'a1'] }), 'twice'],
    ['an action not bound to its choice', picking({ onChoose: { event: { name: 'choose_account', context: { account: { '@path': '/other' } } } } }), 'bound'],
    ['an action with no choice in its context', picking({ onChoose: { event: { name: 'choose_account', context: {} } } }), 'context'],
    ['no components', [], 'root'],
    ['an empty stack', [stack('root')], 'children'],
    ['a blank text', [stack('root', 'say'), say('say', '  ')], 'text'],
    ['a blank label', picking({ label: ' ' }), 'label'],
  ])('is refused as a whole for %s', (_, components, reason) => {
    const screen = read(...components);

    expect(screen).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } });
    expect(reasonFor(...components)).toContain(reason);
  });

  it('tells the model which component is wrong, and where in it', () => {
    const reason = reasonFor(stack('root', 'pick'), choice({ value: { '@path': 7 }, tone: 'loud' }));

    expect(reason).toContain('component 2 is not in the catalog');
    expect(reason).toContain('value.@path: ');
    expect(reason).toContain('; ');
  });

  const many = (count: number) => {
    const ids = Array.from({ length: count - 1 }, (_, index) => `s${String(index)}`);
    return [stack('root', ...ids), ...ids.map((id) => say(id, 'x'))];
  };

  it('takes as many components, and words, as a screen holds', () => {
    expect(read(...many(ASSISTANT_LIMITS.components)).ok).toBe(true);
    expect(read(stack('root', 'say'), say('say', 'x'.repeat(ASSISTANT_LIMITS.text))).ok).toBe(true);
  });

  it('tells the model how much a screen holds', () => {
    expect(reasonFor(...many(ASSISTANT_LIMITS.components + 1))).toContain('at most 20 components');
    expect(reasonFor(stack('root', 'say'), say('say', 'x'.repeat(ASSISTANT_LIMITS.text + 1)))).toContain('5000 characters');
  });

  it.each([
    ['components', many(ASSISTANT_LIMITS.components + 1)],
    ['words', [stack('root', 'say'), say('say', 'x'.repeat(ASSISTANT_LIMITS.text + 1))]],
    ['words between its text and its label', [stack('root', 'say', 'pick'), say('say', 'x'.repeat(ASSISTANT_LIMITS.text)), choice()]],
  ])('is too large with more %s than one holds', (_, components) => {
    expect(read(...components)).toMatchObject({ ok: false, error: { code: 'LIMIT_REACHED' } });
  });
});
