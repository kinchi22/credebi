import { ENTRY_TEMPLATE_LIMIT } from '@repo/core/entry-templates';
import { total, type ExpectedTemplate } from './edge-catalog';
import { type Book, type TemplateLine } from './edge-book';
import { type OwnCase, type SharedCase } from './edge-spec';

const listing = (
  book: Book,
  title: string,
  memo: string,
  lines: readonly TemplateLine[],
): ExpectedTemplate => {
  book.template(title, memo, lines);
  return { title, memo, lines };
};

export const BLANK_AMOUNT_TEMPLATE: SharedCase = {
  id: 'blank-amount-template',
  purpose:
    'Frequent entries with an amount left blank: one with every amount blank, and one with the debit given and the credit blank. A blank amount is kept as blank, and neither template is refused for not balancing.',
  build: ({ book, text, common: { wallet, spending } }) => [
    {
      kind: 'templates',
      templates: [
        listing(book, text('tplBlankTitle'), text('tplBlankMemo'), [
          { account: spending, side: 'debit', amount: null },
          { account: wallet, side: 'credit', amount: null },
        ]),
        listing(book, text('tplHalfTitle'), '', [
          { account: spending, side: 'debit', amount: 12 },
          { account: wallet, side: 'credit', amount: null },
        ]),
      ],
    },
  ],
};

export const ENDED_ACCOUNT_TEMPLATE: SharedCase = {
  id: 'ended-account-template',
  purpose:
    'A frequent entry naming an Account whose Active period has ended, which still holds an Entry on its last month. The template keeps the Account.',
  build: ({ book, text, common: { wallet } }) => {
    const ended = book.account('expense', text('tplEndedAccount'), { until: '2025-12-31' });
    book.move('2025-12-10', text('tplEndedBill'), ended, wallet, 30);
    return [
      {
        kind: 'templates',
        templates: [
          listing(book, text('tplEndedTitle'), '', [
            { account: ended, side: 'debit', amount: 30 },
            { account: wallet, side: 'credit', amount: 30 },
          ]),
        ],
      },
      { kind: 'income', from: '2025-12-01', to: '2025-12-31', accounts: [total(ended, 30)] },
    ];
  },
};

export const REMOVED_ACCOUNT_TEMPLATE: SharedCase = {
  id: 'removed-account-template',
  purpose:
    'A frequent entry whose debit Account was removed from the chart of accounts. The line stays, with its Side and amount and no Account, and the other line keeps its Account.',
  build: ({ book, text, common: { wallet } }) => {
    const removed = book.account('expense', text('tplRemovedAccount'));
    book.template(text('tplRemovedTitle'), '', [
      { account: removed, side: 'debit', amount: 20 },
      { account: wallet, side: 'credit', amount: 20 },
    ]);
    book.remove(removed);
    return [
      {
        kind: 'templates',
        templates: [
          {
            title: text('tplRemovedTitle'),
            memo: '',
            lines: [
              { account: null, side: 'debit', amount: 20 },
              { account: wallet, side: 'credit', amount: 20 },
            ],
          },
        ],
      },
    ];
  },
};

export const SEVERAL_LINES_TEMPLATE: SharedCase = {
  id: 'several-lines-template',
  purpose:
    'A frequent entry of four lines, two debit lines against two credit lines, every amount given and Balanced. Its lines keep their order.',
  build: ({ book, text, common: { wallet, spending } }) => {
    const tips = book.account('expense', text('tplSplitTips'));
    const card = book.account('liability', text('tplSplitCard'));
    return [
      {
        kind: 'templates',
        templates: [
          listing(book, text('tplSplitTitle'), text('tplSplitMemo'), [
            { account: spending, side: 'debit', amount: 70 },
            { account: tips, side: 'debit', amount: 10 },
            { account: wallet, side: 'credit', amount: 50 },
            { account: card, side: 'credit', amount: 30 },
          ]),
        ],
      },
    ];
  },
};

export const ENTRY_TEMPLATE_LIMIT_CASE: OwnCase = {
  id: 'entry-template-limit',
  part: 'entry-template-limit',
  purpose:
    'A User who holds the most frequent entries allowed, 50. All 50 are listed in the order they were added, and adding another is refused as over the limit. Held in a Seed User of its own, because it fills the whole list.',
  build: ({ book, text }) => {
    const wallet = book.account('asset', text('wallet'));
    const spending = book.account('expense', text('spending'));
    const templates = Array.from({ length: ENTRY_TEMPLATE_LIMIT }, (_, index) =>
      listing(book, `${text('tplLimitTitle')} ${String(index + 1).padStart(2, '0')}`, '', [
        { account: spending, side: 'debit', amount: (index + 1) * 10 },
        { account: wallet, side: 'credit', amount: (index + 1) * 10 },
      ]),
    );
    return [{ kind: 'templates', templates, listed: ENTRY_TEMPLATE_LIMIT, refusesAnother: true }];
  },
};
