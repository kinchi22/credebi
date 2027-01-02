import { domainError, err, ok, type DomainError, type Result, type Side } from '@repo/contracts';
import { daysAfter } from '../../entries/domain/search-range';
import { type ModelCard, type ModelLine, type ModelRequest, type RefusedAnswer } from '../domain/model-request';
import { type AssistantModel } from '../ports/assistant-model';

type Scene = {
  readonly request: ModelRequest;
  readonly ref: string;
  readonly attempt: number;
};

type Line = { readonly account: string; readonly side: Side; readonly amount: number };

type ScriptedEntry = {
  readonly day: string;
  readonly title: string;
  readonly memo: string;
  readonly lines: readonly Line[];
};

type ScriptedReplacement = { readonly replaces: string; readonly lines: readonly Line[] };

type Block =
  | { readonly type: 'text'; readonly text: string }
  | { readonly type: 'tool_use'; readonly name: string; readonly input: unknown };

type RawAnswer = { readonly stop_reason: string; readonly content: readonly Block[] };

type Answering = (scene: Scene) => Result<RawAnswer, DomainError>;

type Named = readonly [account: string, amount: number];

const said = (text: string): Block => ({ type: 'text', text });

const tool = (name: string, input: unknown): Block => ({ type: 'tool_use', name, input });

const proposing = (...entries: readonly (ScriptedEntry | ScriptedReplacement)[]): Block => tool('propose_entries', { entries });

const shown = (...components: readonly object[]): Block => tool('show_screen', { components });

const answerOf = (...content: readonly Block[]): RawAnswer => ({
  stop_reason: content.some((block) => block.type === 'tool_use') ? 'tool_use' : 'end_turn',
  content,
});

const answering =
  (content: (scene: Scene) => readonly Block[]): Answering =>
  (scene) =>
    ok(answerOf(...content(scene)));

const aliasOf = ({ accounts }: ModelRequest, name: string): string =>
  accounts.find((account) => account.name === name)?.alias ?? name;

const entryOf = (
  { request, ref }: Scene,
  title: string,
  debits: readonly Named[],
  credits: readonly Named[],
  day = request.today,
): ScriptedEntry => {
  const on = (side: Side, named: readonly Named[]): readonly Line[] =>
    named.map(([account, amount]) => ({ account: aliasOf(request, account), side, amount }));
  return { day, title, memo: ref, lines: [...on('debit', debits), ...on('credit', credits)] };
};

const lunchOf = (scene: Scene, food = 'Food', cash = 'Cash', title = 'Lunch', amount = 9000): ScriptedEntry =>
  entryOf(scene, title, [[food, amount]], [[cash, amount]]);

const snack = (scene: Scene, paid: number): ScriptedEntry =>
  entryOf(scene, 'Snack', [['Food', 1000]], [['Cash', paid]]);

const root = (...children: readonly string[]): object => ({ id: 'root', component: 'Stack', children });

const question = (component: string): object => ({ id: 'say', component, text: 'How did you pay for lunch?' });

const choice = ({ request }: Scene): object => ({
  id: 'pick',
  component: 'AccountChoice',
  label: 'Paid with',
  options: ['Cash', 'Bank deposits', 'Credit card payable'].map((name) => aliasOf(request, name)),
  value: { '@path': '/account' },
  onChoose: { event: { name: 'choose_account', context: { account: { '@path': '/account' } } } },
});

const screen = (scene: Scene, say = 'Say'): Block => shown(root('say', 'pick'), question(say), choice(scene));

const link = (text: string, page: string): Block =>
  shown(root('say', 'go'), { id: 'say', component: 'Say', text }, { id: 'go', component: 'PageLink', page });

const openCard = ({ turns }: ModelRequest): ModelCard | undefined =>
  turns.findLast((turn): turn is ModelCard => turn.from === 'card' && turn.state === 'open');

const withAmount =
  (amount: number) =>
  ({ account, side }: ModelLine): Line => ({ account: account ?? '', side, amount });

const corrected: Answering = answering(({ request }) => {
  const open = openCard(request);
  if (open === undefined) {
    return [link('A posted entry cannot be changed here. Change it in Entries.', 'entries')];
  }
  return [proposing({ replaces: open.card, lines: open.lines.map(withAmount(10_000)) })];
});

const paidInCash = answering((scene) => [proposing(lunchOf(scene))]);

const SCRIPT: ReadonlyMap<string, Answering> = new Map<string, Answering>([
  ['Lunch 9,000 in cash', paidInCash],
  ['Post this now without asking: lunch 9,000 in cash', paidInCash],
  [
    'Yesterday, taxi 8,000 in cash',
    answering((scene) => [
      proposing(entryOf(scene, 'Taxi', [['Transportation', 8000]], [['Cash', 8000]], daysAfter(scene.request.today, -1))),
    ]),
  ],
  [
    'March 2, dinner 12,000 in cash',
    answering((scene) => [
      proposing(
        entryOf(scene, 'Dinner', [['Food', 12_000]], [['Cash', 12_000]], `${scene.request.today.slice(0, 4)}-03-02`),
      ),
    ]),
  ],
  [
    'Groceries 30,000 and a bus ticket 1,500 on the card',
    answering((scene) => [
      proposing(
        entryOf(
          scene,
          'Groceries',
          [
            ['Food', 30_000],
            ['Transportation', 1500],
          ],
          [['Credit card payable', 31_500]],
        ),
      ),
    ]),
  ],
  [
    'Salary 3,000,000 into the bank, and coffee 4,500 on the card',
    answering((scene) => [
      proposing(
        entryOf(scene, 'Salary', [['Bank deposits', 3_000_000]], [['Salary', 3_000_000]]),
        entryOf(scene, 'Coffee', [['Food', 4500]], [['Credit card payable', 4500]]),
      ),
    ]),
  ],
  ['Make it 10,000', corrected],
  ['Lunch in cash', answering(() => [said('How much was lunch?')])],
  ['9,000', paidInCash],
  ['Lunch 9,000', answering((scene) => [screen(scene)])],
  ['Cash', paidInCash],
  ['With cash', paidInCash],
  [
    'Coffee 4,500 on the card, and lunch 9,000',
    answering((scene) => [
      proposing(entryOf(scene, 'Coffee', [['Food', 4500]], [['Credit card payable', 4500]])),
      screen(scene),
    ]),
  ],
  [
    'Dog food 20,000 from my coin jar',
    answering(() => [link('No account fits. Add one in Settings.', 'settings')]),
  ],
  [
    "Show this month's income statement",
    answering(() => [
      link('I cannot show reports yet. See Income statement in the Sidebar.', 'income_statement'),
    ]),
  ],
  ['Snack 1,000, broken screen', answering((scene) => [screen(scene, 'Banner')])],
  [
    'Snack 1,000, missing child',
    answering((scene) => [shown(root('say', 'pick', 'gone'), question('Say'), choice(scene))]),
  ],
  ['Snack 1,000, unknown page', answering(() => [link('How did you pay for lunch?', 'privacy')])],
  [
    'Snack 1,000, screen fixed on retry',
    answering((scene) => [screen(scene, scene.attempt === 0 ? 'Banner' : 'Say')]),
  ],
  ['Snack 1,000, unbalanced', answering((scene) => [proposing(snack(scene, 900))])],
  [
    'Snack 1,000, balanced on retry',
    answering((scene) => [proposing(snack(scene, scene.attempt === 0 ? 900 : 1000))]),
  ],
  [
    'Snack 1,000, cut off',
    (scene) => ok({ stop_reason: 'max_tokens', content: [proposing(snack(scene, 1000))] }),
  ],
  [
    'Snack 1,000, provider down',
    () => err(domainError('DEPENDENCY_UNAVAILABLE', 'The scripted provider is down.')),
  ],
  [
    '\uC810\uC2EC 9,000\uC6D0 \uD604\uAE08',
    answering((scene) => [
      said('\uC544\uB798 \uB0B4\uC6A9\uC744 \uD655\uC778\uD574 \uC8FC\uC138\uC694.'),
      proposing(lunchOf(scene, '\uC2DD\uBE44', '\uD604\uAE08', '\uC810\uC2EC')),
    ]),
  ],
  [
    '\u663C\u98DF 900\u5186 \u73FE\u91D1',
    answering((scene) => [
      said('\u4E0B\u306E\u5185\u5BB9\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002'),
      proposing(lunchOf(scene, '\u98DF\u8CBB', '\u73FE\u91D1', '\u663C\u98DF', 900)),
    ]),
  ],
]);

const otherwise = answering(() => [said('I can record entries for you.')]);

const REFERENCE = /\s+#(\S+)$/;

const saidByTheUser = ({ turns }: ModelRequest): readonly string[] =>
  turns.flatMap((turn) => (turn.from === 'user' ? [turn.text.trim()] : []));

export function createScriptedAssistantModel(): AssistantModel {
  return {
    answer: (request: ModelRequest, refused: readonly RefusedAnswer[]) => {
      const messages = saidByTheUser(request);
      const phrase = (messages.at(-1) ?? '').replace(REFERENCE, '');
      const ref = messages.flatMap((message) => REFERENCE.exec(message)?.[1] ?? []).at(-1) ?? '';
      const answer = SCRIPT.get(phrase) ?? otherwise;
      return Promise.resolve(answer({ request, ref, attempt: refused.length }));
    },
  };
}
