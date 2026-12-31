import { type AssistantPage } from '@repo/contracts';
import {
  ASSETS_AND_LIABILITIES_PATH,
  ASSETS_AND_LIABILITIES_TREND_PATH,
  ASSISTANT_PATH,
  BUDGET_PATH,
  CONTACT_PATH,
  ENTRY_SEARCH_PATH,
  INCOME_STATEMENT_PATH,
  INCOME_STATEMENT_TREND_PATH,
  SETTINGS_PATH,
  SIGNED_IN_HOME,
} from '../server/return-path';

export const SIGNED_IN_PAGES = {
  entries: { href: SIGNED_IN_HOME, label: 'sidebar.entries' },
  assistant: { href: ASSISTANT_PATH, label: 'sidebar.assistant' },
  entry_search: { href: ENTRY_SEARCH_PATH, label: 'sidebar.entrySearch' },
  income_statement: { href: INCOME_STATEMENT_PATH, label: 'sidebar.incomeStatement' },
  income_statement_trend: {
    href: INCOME_STATEMENT_TREND_PATH,
    label: 'sidebar.incomeStatementTrend',
  },
  budget: { href: BUDGET_PATH, label: 'sidebar.budget' },
  assets_and_liabilities: { href: ASSETS_AND_LIABILITIES_PATH, label: 'sidebar.assetsAndLiabilities' },
  assets_and_liabilities_trend: {
    href: ASSETS_AND_LIABILITIES_TREND_PATH,
    label: 'sidebar.assetsAndLiabilitiesTrend',
  },
  settings: { href: SETTINGS_PATH, label: 'sidebar.settings' },
  contact: { href: CONTACT_PATH, label: 'sidebar.contact' },
} as const satisfies Record<AssistantPage, { readonly href: string; readonly label: string }>;
