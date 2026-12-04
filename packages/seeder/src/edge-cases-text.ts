import { DESCRIPTION_MAX_LENGTH, NAME_MAX_LENGTH } from '@repo/core/accounts';
import { MEMO_MAX_LENGTH, TITLE_MAX_LENGTH } from '@repo/core/entries';
import { total } from './edge-catalog';
import { type SharedCase } from './edge-spec';
import { VOCABULARY } from './vocabulary';

export function fitted(unit: string, length: number): string {
  const characters = Array.from(unit.repeat(length));
  return characters.slice(0, length).join('');
}

const ARABIC_GREETING = '\u0645\u0631\u062D\u0628\u0627';
const COMBINING_ACCENT = 'cafe\u0301';
const FAMILY_EMOJI = '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}';
const HOT_BEVERAGE = '\u2615';

export const LONG_TEXT: SharedCase = {
  id: 'long-text',
  purpose:
    'An Account name and description, and an Entry Title and memo, each as long as the app allows, counted in characters.',
  build: ({ book, text, common: { wallet } }) => {
    const name = fitted(text('longUnit'), NAME_MAX_LENGTH);
    const description = fitted(text('longMemoUnit'), DESCRIPTION_MAX_LENGTH);
    const title = fitted(text('longUnit'), TITLE_MAX_LENGTH);
    const memo = fitted(text('longMemoUnit'), MEMO_MAX_LENGTH);
    const account = book.account('expense', name, { description });
    book.move('2025-07-05', title, account, wallet, 12, { memo });
    return [
      { kind: 'income', from: '2025-07-01', to: '2025-07-31', accounts: [total(account, 12)], expense: 12 },
      { kind: 'search', title, entries: [{ date: '2025-07-05', title, total: 12 }] },
      {
        kind: 'search',
        memo: fitted(text('longMemoUnit'), 60),
        entries: [{ date: '2025-07-05', title, total: 12 }],
      },
    ];
  },
};

export const MULTILINGUAL_TEXT: SharedCase = {
  id: 'multilingual-text',
  purpose:
    'Korean, Japanese, English, right-to-left, combining, emoji and joined-emoji text in one Account name, Title and memo, whatever Language the Seed User is in.',
  build: ({ book, common: { wallet } }) => {
    const { ko, ja, en } = {
      ko: VOCABULARY.ko.edge.word,
      ja: VOCABULARY.ja.edge.word,
      en: VOCABULARY.en.edge.word,
    };
    const name = `${ko}/${ja}/${en}`;
    const title = `${ko} ${ja} ${en} ${HOT_BEVERAGE}`;
    const memo = `${ARABIC_GREETING} ${COMBINING_ACCENT} ${FAMILY_EMOJI}`;
    const account = book.account('expense', name);
    book.move('2025-08-08', title, account, wallet, 7, { memo });
    return [
      { kind: 'income', from: '2025-08-01', to: '2025-08-31', accounts: [total(account, 7)], expense: 7 },
      { kind: 'search', title, entries: [{ date: '2025-08-08', title, total: 7 }] },
      { kind: 'search', memo: ARABIC_GREETING, entries: [{ date: '2025-08-08', title, total: 7 }] },
      { kind: 'search', memo: FAMILY_EMOJI, entries: [{ date: '2025-08-08', title, total: 7 }] },
    ];
  },
};
