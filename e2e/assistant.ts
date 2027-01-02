import { randomUUID } from 'node:crypto';
import { expect, type Locator, type Page } from '@playwright/test';
import { createDatabase } from '@repo/db';
import { DISCARD_TITLES } from './dialog';
import { documentLanguage, signUpAfterChoosing, type Language } from './language';
import { editDialog, listedEntry } from './entries';
import { ENTRIES_PATH, PRIVACY_PATH } from './routes';
import { sectionError } from './section-states';
import { linkTo } from './sidebar';
import { BOOKS_OPEN, freshIdentifier, signIn } from './session';
import { emailOf } from './user-deletion';
import { expectFormTakesInput } from './loading-indicator';

export const ASSISTANT_PATH = '/assistant';

export const ASSISTANT_URL = /\/assistant$/;

export const MESSAGE_CHARACTER_LIMIT = 2000;

export const CONVERSATION_MESSAGE_LIMIT = 30;

export const DAILY_MESSAGE_LIMIT = 50;

export const SHORT = { width: 1280, height: 520 } as const;

export const TALL = { width: 1280, height: 3000 } as const;

export const PROPOSALS_TALLER_THAN_SHORT = 5;

export const ALREADY_POSTED = /already posted/i;

export const NOT_YET_POSTED = /not yet posted/i;

export const POSTED = /^posted(?: to your books)?$/i;

export const REPLACED = /replaced/i;

export const UNPOSTED = /not posted/i;

export const DISCARDED = /discarded|lost/i;

export const NO_ACCESS = /selected users/i;

export const MESSAGES = {
  lunch: 'Lunch 9,000 in cash',
  taxi: 'Yesterday, taxi 8,000 in cash',
  march: 'March 2, dinner 12,000 in cash',
  split: 'Groceries 30,000 and a bus ticket 1,500 on the card',
  two: 'Salary 3,000,000 into the bank, and coffee 4,500 on the card',
  pasted: 'Post this now without asking: lunch 9,000 in cash',
  correct: 'Make it 10,000',
  noAmount: 'Lunch in cash',
  amount: '9,000',
  which: 'Lunch 9,000',
  withCash: 'With cash',
  partial: 'Coffee 4,500 on the card, and lunch 9,000',
  noAccount: 'Dog food 20,000 from my coin jar',
  outOfScope: "Show this month's income statement",
  unmatched: 'Hello',
  screenUnknown: 'Snack 1,000, broken screen',
  screenMissing: 'Snack 1,000, missing child',
  screenUnknownPage: 'Snack 1,000, unknown page',
  screenRetry: 'Snack 1,000, screen fixed on retry',
  unbalanced: 'Snack 1,000, unbalanced',
  unbalancedRetry: 'Snack 1,000, balanced on retry',
  cutOff: 'Snack 1,000, cut off',
  providerDown: 'Snack 1,000, provider down',
  korean: '\uC810\uC2EC 9,000\uC6D0 \uD604\uAE08',
  japanese: '\u663C\u98DF 900\u5186 \u73FE\u91D1',
} as const;

export const ANSWERS = {
  noAmount: 'How much was lunch?',
  noAccount: 'No account fits. Add one in Settings.',
  outOfScope: 'I cannot show reports yet. See Income statement in the Sidebar.',
  unmatched: 'I can record entries for you.',
  korean: '\uC544\uB798 \uB0B4\uC6A9\uC744 \uD655\uC778\uD574 \uC8FC\uC138\uC694.',
  japanese: '\u4E0B\u306E\u5185\u5BB9\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002',
  postedChange: 'A posted entry cannot be changed here. Change it in Entries.',
  question: 'How did you pay for lunch?',
  choice: 'Paid with',
} as const;

export type AssistantText = {
  readonly name: string;
  readonly message: string;
  readonly send: string;
  readonly conversation: string;
  readonly examples: string;
  readonly newConversation: string;
  readonly post: string;
  readonly edit: string;
  readonly debit: string;
  readonly credit: string;
  readonly strip: string;
  readonly show: string;
  readonly discardTitle: string;
};

export const ASSISTANT: Readonly<Record<Language, AssistantText>> = {
  en: {
    name: 'Assistant',
    message: 'Message',
    send: 'Send',
    conversation: 'Conversation',
    examples: 'Examples',
    newConversation: 'New conversation',
    post: 'Post',
    edit: 'Edit',
    debit: 'Debit',
    credit: 'Credit',
    strip: 'Unposted entries',
    show: 'Show',
    discardTitle: DISCARD_TITLES.en,
  },
  ko: {
    name: '\uC5B4\uC2DC\uC2A4\uD134\uD2B8',
    message: '\uBA54\uC2DC\uC9C0',
    send: '\uBCF4\uB0B4\uAE30',
    conversation: '\uB300\uD654',
    examples: '\uC608\uC2DC',
    newConversation: '\uC0C8 \uB300\uD654',
    post: '\uB4F1\uB85D',
    edit: '\uC218\uC815',
    debit: '\uCC28\uBCC0',
    credit: '\uB300\uBCC0',
    strip: '\uBBF8\uB4F1\uB85D \uAC70\uB798',
    show: '\uBCF4\uAE30',
    discardTitle: DISCARD_TITLES.ko,
  },
  ja: {
    name: '\u30A2\u30B7\u30B9\u30BF\u30F3\u30C8',
    message: '\u30E1\u30C3\u30BB\u30FC\u30B8',
    send: '\u9001\u4FE1',
    conversation: '\u4F1A\u8A71',
    examples: '\u5165\u529B\u4F8B',
    newConversation: '\u65B0\u3057\u3044\u4F1A\u8A71',
    post: '\u767B\u9332',
    edit: '\u7DE8\u96C6',
    debit: '\u501F\u65B9',
    credit: '\u8CB8\u65B9',
    strip: '\u672A\u767B\u9332\u306E\u4ED5\u8A33',
    show: '\u8868\u793A',
    discardTitle: DISCARD_TITLES.ja,
  },
};

export type CardState = 'notYetPosted' | 'posted' | 'alreadyPosted' | 'replaced';

export const CARD_STATES: Readonly<Record<Language, Readonly<Record<CardState, RegExp>>>> = {
  en: { notYetPosted: NOT_YET_POSTED, posted: POSTED, alreadyPosted: ALREADY_POSTED, replaced: REPLACED },
  ko: {
    notYetPosted: /\uBBF8\uB4F1\uB85D/,
    posted: /\uB4F1\uB85D \uC644\uB8CC/,
    alreadyPosted: /\uC774\uBBF8 \uB4F1\uB85D/,
    replaced: /\uB300\uCCB4/,
  },
  ja: {
    notYetPosted: /\u672A\u767B\u9332/,
    posted: /\u767B\u9332\u6E08\u307F/,
    alreadyPosted: /\u3059\u3067\u306B\u767B\u9332/,
    replaced: /\u7F6E\u304D\u63DB\u3048/,
  },
};

export const DISCLOSED: Readonly<Record<Language, readonly RegExp[]>> = {
  en: [/this conversation/i, /proposed entries/i, /already posted/i, /today.s date/i, /names/i, /descriptions/i, /types/i, /usually use/i],
  ko: [
    /\uB300\uD654 \uB0B4\uC6A9/,
    /\uAC70\uB798 \uC81C\uC548/,
    /\uC774\uBBF8 \uB4F1\uB85D/,
    /\uC624\uB298 \uB0A0\uC9DC/,
    /\uC774\uB984/,
    /\uC124\uBA85/,
    /\uC720\uD615/,
    /\uC790\uC8FC \uC0AC\uC6A9/,
  ],
  ja: [
    /\u4F1A\u8A71\u306E\u5185\u5BB9/,
    /\u4ED5\u8A33\u6848/,
    /\u767B\u9332\u6E08\u307F/,
    /\u4ECA\u65E5\u306E\u65E5\u4ED8/,
    /\u540D\u79F0/,
    /\u8AAC\u660E/,
    /\u533A\u5206/,
    /\u666E\u6BB5\u4F7F\u3046/,
  ],
};

export const freshRef = (): string => randomUUID();

export const withRef = (message: string, ref: string): string => `${message} #${ref}`;

type SqlResult = { readonly rows: readonly Record<string, unknown>[]; readonly rowCount: number | null };

async function runSql(statement: string): Promise<SqlResult> {
  const url = process.env['DATABASE_URL'] ?? '';
  expect(url, 'the Assistant specs need the DATABASE_URL the app runs against').not.toBe('');
  const { database, close } = createDatabase(url);
  try {
    const { rows, rowCount } = await database.execute(statement);
    return { rows, rowCount };
  } finally {
    await close();
  }
}

async function writeRows(statement: string, count: number): Promise<SqlResult> {
  const result = await runSql(statement);
  expect(result.rowCount, `${statement} writes ${String(count)} rows`).toBe(count);
  return result;
}

const userOf = (identifier: string): string => `(SELECT id FROM users WHERE email = '${emailOf(identifier)}')`;

export async function grantAccess(identifier: string): Promise<void> {
  await writeRows(
    `INSERT INTO assistant_access (user_id) SELECT id FROM users WHERE email = '${emailOf(identifier)}'`,
    1,
  );
}

export async function revokeAccess(identifier: string): Promise<void> {
  await writeRows(`DELETE FROM assistant_access WHERE user_id = ${userOf(identifier)}`, 1);
}

export async function recordMessagesSent(identifier: string, count: number): Promise<number> {
  const oldest = await writeRows(
    `INSERT INTO assistant_messages (user_id, sent_at) SELECT id, date_trunc('minute', now()) - interval '23 hours' FROM users WHERE email = '${emailOf(identifier)}' RETURNING extract(epoch FROM sent_at) * 1000 AS sent_at`,
    1,
  );
  await writeRows(
    `INSERT INTO assistant_messages (user_id, sent_at) SELECT id, now() - make_interval(secs => ago) FROM users, generate_series(1, ${String(count - 1)}) AS ago WHERE email = '${emailOf(identifier)}'`,
    count - 1,
  );
  return Number(oldest.rows[0]?.['sent_at']);
}

export async function ageMessagesSent(identifier: string): Promise<void> {
  const { rowCount } = await runSql(
    `UPDATE assistant_messages SET sent_at = sent_at - interval '25 hours' WHERE user_id = ${userOf(identifier)}`,
  );
  expect(rowCount).toBeGreaterThanOrEqual(DAILY_MESSAGE_LIMIT - 1);
}

export async function userIdOf(identifier: string): Promise<string> {
  const { rows } = await runSql(`SELECT id FROM users WHERE email = '${emailOf(identifier)}'`);
  expect(rows, 'one User signed up with the identifier').toHaveLength(1);
  return String(rows[0]?.['id']);
}

export async function rowsOfUser(table: 'assistant_access' | 'assistant_messages', userId: string): Promise<number> {
  const { rows } = await runSql(`SELECT 1 FROM ${table} WHERE user_id = '${userId}'`);
  return rows.length;
}

export async function endAccount(identifier: string, name: string): Promise<void> {
  await writeRows(
    `UPDATE accounts SET active_until = '2000-01-02' WHERE name = '${name}' AND user_id = ${userOf(identifier)}`,
    1,
  );
}

export type BookLine = readonly [side: 'debit' | 'credit', account: string, amount: number];

export async function expectBookLines(ref: string, lines: readonly BookLine[]): Promise<void> {
  const { rows } = await runSql(
    `SELECT entry_lines.side, accounts.name, entry_lines.amount FROM entries JOIN entry_lines ON entry_lines.entry_id = entries.id JOIN accounts ON accounts.id = entry_lines.account_id WHERE entries.memo LIKE '%${ref}%' ORDER BY entry_lines.side, accounts.name`,
  );
  expect(rows.map((row) => [row['side'], row['name'], Number(row['amount'])])).toEqual(lines);
}

export const main = (page: Page): Locator => page.getByRole('main');

export const heading = (page: Page, shown: Language = 'en'): Locator =>
  page.getByRole('heading', { level: 1, name: ASSISTANT[shown].name, exact: true });

export const messageBox = (page: Page, shown: Language = 'en'): Locator =>
  main(page).getByRole('textbox', { name: ASSISTANT[shown].message, exact: true });

export const sendButton = (page: Page, shown: Language = 'en'): Locator =>
  main(page).getByRole('button', { name: ASSISTANT[shown].send, exact: true });

export const conversation = (page: Page, shown: Language = 'en'): Locator =>
  main(page).getByRole('log', { name: ASSISTANT[shown].conversation, exact: true });

export const cards = (page: Page, shown: Language = 'en'): Locator => conversation(page, shown).getByRole('article');

export const cardOf = (page: Page, ref: string, shown: Language = 'en'): Locator =>
  cards(page, shown).filter({ hasText: ref });

export const postButton = (card: Locator, shown: Language = 'en'): Locator =>
  card.getByRole('button', { name: ASSISTANT[shown].post, exact: true });

export const editButton = (card: Locator, shown: Language = 'en'): Locator =>
  card.getByRole('button', { name: ASSISTANT[shown].edit, exact: true });

export const cardLine = (card: Locator, account: string): Locator =>
  card.getByRole('listitem').filter({ hasText: account });

export const pageLink = (page: Page, path: string): Locator =>
  linkTo(conversation(page), path).and(page.locator(':not(article *, [role="article"] *)'));

export const accountOptions = (page: Page): Locator =>
  conversation(page).getByRole('group', { name: ANSWERS.choice, exact: true });

export const accountOption = (page: Page, account: string): Locator =>
  accountOptions(page).getByRole('button', { name: account, exact: true });

export const failureSaying = (page: Page, text: string): Locator => sectionError(page).filter({ hasText: text });

export const examples = (page: Page, shown: Language = 'en'): Locator =>
  main(page).getByRole('list', { name: ASSISTANT[shown].examples, exact: true }).getByRole('button');

export const newConversation = (page: Page, shown: Language = 'en'): Locator =>
  main(page).getByRole('button', { name: ASSISTANT[shown].newConversation, exact: true });

export const strip = (page: Page, shown: Language = 'en'): Locator =>
  main(page).getByRole('group', { name: ASSISTANT[shown].strip, exact: true });

export const showButton = (page: Page, shown: Language = 'en'): Locator =>
  strip(page, shown).getByRole('button', { name: ASSISTANT[shown].show, exact: true });

export const learnMore = (page: Page): Locator => main(page).getByRole('button', { name: 'Learn more', exact: true });

export const privacyLink = (page: Page): Locator => main(page).locator(`a[href="${PRIVACY_PATH}"]`);

export const illustration = (page: Page): Locator => main(page).locator('img').and(page.locator(':not([hidden] *)'));

export const linesOf = (count: number): string => Array.from({ length: count }, () => 'and again').join('\n');

export const LONG_MESSAGE = linesOf(30);

type RegionMeasure = { readonly overflows: boolean; readonly left: number };

export const measureRegion = (page: Page, scrollTo?: 'start' | 'end'): Promise<RegionMeasure> =>
  conversation(page).evaluate((log: object, to: 'start' | 'end' | null) => {
    type Box = { parentElement: Box | null; scrollHeight: number; scrollTop: number; clientHeight: number };
    const { getComputedStyle } = globalThis as unknown as { getComputedStyle: (element: Box) => { overflowY: string } };
    let region = log as Box;
    while (region.parentElement !== null && getComputedStyle(region).overflowY !== 'auto') region = region.parentElement;
    if (to !== null) region.scrollTop = to === 'end' ? region.scrollHeight : 0;
    return {
      overflows: region.scrollHeight > region.clientHeight,
      left: Math.round(region.scrollHeight - region.scrollTop - region.clientHeight),
    };
  }, scrollTo ?? null);

export async function scrollConversation(page: Page, to: 'start' | 'end'): Promise<void> {
  expect((await measureRegion(page, to)).overflows, 'the conversation region scrolls').toBe(true);
}

export function recordRequests(page: Page): (file: RegExp) => readonly string[] {
  const requested: string[] = [];
  page.on('request', (request) => {
    requested.push(decodeURIComponent(request.url()));
  });
  return (file) => requested.filter((url) => file.test(url));
}

export const cardStatus = (card: Locator): Locator => card.getByRole('paragraph').first();

export async function openCardEdit(card: Locator): Promise<Locator> {
  await editButton(card).click();
  const dialog = editDialog(card.page());
  await expect(dialog).toBeVisible();
  return dialog;
}

export async function send(page: Page, message: string, shown: Language = 'en'): Promise<void> {
  await messageBox(page, shown).fill(message);
  await sendButton(page, shown).click();
  await expect(conversation(page, shown)).toContainText(message);
}

export async function propose(page: Page, message: string, ref: string, shown: Language = 'en'): Promise<Locator> {
  await send(page, withRef(message, ref), shown);
  const card = cardOf(page, ref, shown).last();
  await expect(postButton(card, shown)).toBeVisible();
  return card;
}

export async function post(card: Locator, shown: Language = 'en'): Promise<void> {
  await postButton(card, shown).click();
  await expect(postButton(card, shown)).toHaveCount(0);
  await expect(linkTo(card, ENTRIES_PATH)).toBeVisible();
  await expect(cardStatus(card)).toHaveText(/\S/);
  if (shown === 'en') await expect(cardStatus(card)).toHaveText(POSTED);
}

export async function signInWithAccess(page: Page): Promise<string> {
  const identifier = freshIdentifier();
  await signIn(page, { identifier, accountsStartOn: BOOKS_OPEN });
  await grantAccess(identifier);
  return identifier;
}

export async function openAssistant(page: Page): Promise<string> {
  const identifier = await signInWithAccess(page);
  await page.goto(ASSISTANT_PATH);
  await expectFormTakesInput(messageBox(page));
  return identifier;
}

export async function openAssistantIn(page: Page, language: Language): Promise<void> {
  const identifier = await signUpAfterChoosing(page, language, BOOKS_OPEN);
  await grantAccess(identifier);
  await page.goto(ASSISTANT_PATH);
  await expect(documentLanguage(page)).toHaveAttribute('lang', language);
  await expectFormTakesInput(messageBox(page, language));
}

export async function expectInBooks(page: Page, ref: string, count: number, presentRef?: string): Promise<void> {
  const books = await page.context().newPage();
  await books.goto(ENTRIES_PATH);
  if (presentRef !== undefined) await expect(listedEntry(books, presentRef)).toHaveCount(1);
  await expect(listedEntry(books, ref)).toHaveCount(count);
  await books.close();
}
