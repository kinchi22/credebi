import {
  bigint,
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const users = pgTable('users', {
  id: uuid('id').primaryKey(),
  email: text('email').notNull(),
  name: text('name'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
});

export const identities = pgTable(
  'identities',
  {
    provider: text('provider').notNull(),
    providerSubject: text('provider_subject').notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
  },
  (table) => [
    primaryKey({ columns: [table.provider, table.providerSubject] }),
    index('identities_user_id_idx').on(table.userId),
  ],
);

export const sessions = pgTable(
  'sessions',
  {
    tokenHash: text('token_hash').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (table) => [index('sessions_user_id_idx').on(table.userId)],
);

export const entries = pgTable(
  'entries',
  {
    id: uuid('id').primaryKey(),
    entryDate: date('entry_date').notNull(),
    memo: text('memo').notNull(),
    title: text('title').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    enteredAt: timestamp('entered_at', { withTimezone: true }).notNull().defaultNow(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    reversesEntryId: uuid('reverses_entry_id').unique(),
  },
  (table) => [
    index('entries_user_id_idx').on(table.userId),
    unique('entries_id_user_id_unique').on(table.id, table.userId),
    foreignKey({
      name: 'entries_reverses_entry_fk',
      columns: [table.reversesEntryId, table.userId],
      foreignColumns: [table.id, table.userId],
    }),
  ],
);

export const accountGroups = pgTable(
  'account_groups',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    accountType: text('account_type').notNull(),
    name: text('name').notNull(),
    description: text('description'),
    position: integer('position').notNull(),
    collapsed: boolean('collapsed').notNull().default(false),
  },
  (table) => [
    unique('account_groups_id_user_id_account_type_unique').on(
      table.id,
      table.userId,
      table.accountType,
    ),
    uniqueIndex('account_groups_user_id_account_type_name_idx').on(
      table.userId,
      table.accountType,
      sql`lower(${table.name})`,
    ),
  ],
);

export const accounts = pgTable(
  'accounts',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    accountType: text('account_type').notNull(),
    groupId: uuid('group_id'),
    name: text('name').notNull(),
    description: text('description'),
    position: integer('position'),
    activeFrom: date('active_from').notNull(),
    activeUntil: date('active_until'),
    removedAt: timestamp('removed_at', { withTimezone: true }),
    fixed: boolean('fixed').notNull().default(false),
  },
  (table) => [
    unique('accounts_id_user_id_unique').on(table.id, table.userId),
    foreignKey({
      name: 'accounts_group_fk',
      columns: [table.groupId, table.userId, table.accountType],
      foreignColumns: [accountGroups.id, accountGroups.userId, accountGroups.accountType],
    }),
    uniqueIndex('accounts_user_id_name_idx')
      .on(table.userId, sql`lower(${table.name})`)
      .where(sql`${table.removedAt} is null`),
    index('accounts_group_id_idx').on(table.groupId),
    check('accounts_fixed_revenue_or_expense', sql`not ${table.fixed} or ${table.accountType} in ('revenue', 'expense')`),
  ],
);

export const entryLines = pgTable(
  'entry_lines',
  {
    entryId: uuid('entry_id').notNull(),
    lineNumber: smallint('line_number').notNull(),
    accountId: uuid('account_id').notNull(),
    userId: uuid('user_id').notNull(),
    side: text('side').notNull(),
    amount: bigint('amount', { mode: 'number' }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.entryId, table.lineNumber] }),
    index('entry_lines_account_id_idx').on(table.accountId),
    foreignKey({
      name: 'entry_lines_entry_fk',
      columns: [table.entryId, table.userId],
      foreignColumns: [entries.id, entries.userId],
    }).onDelete('cascade'),
    foreignKey({
      name: 'entry_lines_account_fk',
      columns: [table.accountId, table.userId],
      foreignColumns: [accounts.id, accounts.userId],
    }),
  ],
);

export const entryTemplates = pgTable(
  'entry_templates',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    memo: text('memo').notNull(),
    position: integer('position').notNull(),
    repeatEvery: text('repeat_every'),
    repeatFirstDay: date('repeat_first_day'),
    repeatMonthEnd: boolean('repeat_month_end'),
    repeatWeekend: text('repeat_weekend'),
  },
  (table) => [
    unique('entry_templates_id_user_id_unique').on(table.id, table.userId),
    uniqueIndex('entry_templates_user_id_title_idx').on(table.userId, sql`lower(${table.title})`),
    check(
      'entry_templates_repeat_whole',
      sql`num_nulls(${table.repeatEvery}, ${table.repeatFirstDay}, ${table.repeatMonthEnd}, ${table.repeatWeekend}) in (0, 4)`,
    ),
    check('entry_templates_repeat_every_known', sql`${table.repeatEvery} in ('month', 'year')`),
    check('entry_templates_repeat_weekend_known', sql`${table.repeatWeekend} in ('stay', 'before', 'after')`),
  ],
);

export const entryTemplateLines = pgTable(
  'entry_template_lines',
  {
    templateId: uuid('template_id').notNull(),
    lineNumber: smallint('line_number').notNull(),
    userId: uuid('user_id').notNull(),
    side: text('side').notNull(),
    amount: bigint('amount', { mode: 'number' }),
    accountId: uuid('account_id'),
  },
  (table) => [
    primaryKey({ columns: [table.templateId, table.lineNumber] }),
    index('entry_template_lines_account_id_idx').on(table.accountId),
    foreignKey({
      name: 'entry_template_lines_template_fk',
      columns: [table.templateId, table.userId],
      foreignColumns: [entryTemplates.id, entryTemplates.userId],
    }).onDelete('cascade'),
    foreignKey({
      name: 'entry_template_lines_account_fk',
      columns: [table.accountId, table.userId],
      foreignColumns: [accounts.id, accounts.userId],
    }).onDelete('set null'),
  ],
);

export const budgets = pgTable(
  'budgets',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    accountId: uuid('account_id').notNull(),
    month: date('month').notNull(),
    amount: bigint('amount', { mode: 'number' }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.accountId, table.month] }),
    index('budgets_user_id_month_idx').on(table.userId, table.month),
    foreignKey({
      name: 'budgets_account_fk',
      columns: [table.accountId, table.userId],
      foreignColumns: [accounts.id, accounts.userId],
    }).onDelete('cascade'),
    check('budgets_month_first_day', sql`extract(day from ${table.month}) = 1`),
    check('budgets_amount_positive', sql`${table.amount} > 0`),
  ],
);

export const userSettings = pgTable('user_settings', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  entryFormMode: text('entry_form_mode').notNull(),
  language: text('language').notNull().default('en'),
});

export const userChartViews = pgTable(
  'user_chart_views',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    chartId: text('chart_id').notNull(),
    shownSeriesIds: text('shown_series_ids').array().notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.chartId] })],
);

export const connections = pgTable(
  'connections',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    clientId: text('client_id').notNull(),
    clientName: text('client_name').notNull(),
    redirectUris: text('redirect_uris').array().notNull(),
    approvedRedirectUri: text('approved_redirect_uri').notNull(),
    scopes: text('scopes').array().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    index('connections_user_id_idx').on(table.userId),
    unique('connections_id_user_id_unique').on(table.id, table.userId),
  ],
);

export const authorizationCodes = pgTable(
  'authorization_codes',
  {
    codeHash: text('code_hash').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    clientId: text('client_id').notNull(),
    clientName: text('client_name').notNull(),
    redirectUris: text('redirect_uris').array().notNull(),
    scopes: text('scopes').array().notNull(),
    codeChallenge: text('code_challenge').notNull(),
    redirectUri: text('redirect_uri').notNull(),
    resource: text('resource').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (table) => [index('authorization_codes_user_id_idx').on(table.userId)],
);

export const accessTokens = pgTable(
  'access_tokens',
  {
    tokenHash: text('token_hash').primaryKey(),
    connectionId: uuid('connection_id')
      .notNull()
      .references(() => connections.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (table) => [index('access_tokens_connection_id_idx').on(table.connectionId)],
);

export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    tokenHash: text('token_hash').primaryKey(),
    connectionId: uuid('connection_id')
      .notNull()
      .references(() => connections.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    replacedByHash: text('replaced_by_hash'),
  },
  (table) => [index('refresh_tokens_connection_id_idx').on(table.connectionId)],
);

export const requestKeys = pgTable(
  'request_keys',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    key: text('key').notNull(),
    entryId: uuid('entry_id').notNull(),
    connectionId: uuid('connection_id'),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.key] }),
    foreignKey({
      name: 'request_keys_entry_fk',
      columns: [table.entryId, table.userId],
      foreignColumns: [entries.id, entries.userId],
    }),
    foreignKey({
      name: 'request_keys_connection_fk',
      columns: [table.connectionId, table.userId],
      foreignColumns: [connections.id, connections.userId],
    }).onDelete('set null'),
    index('request_keys_entry_id_idx').on(table.entryId),
    index('request_keys_connection_id_idx').on(table.connectionId),
  ],
);

export const assistantAccess = pgTable('assistant_access', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  grantedAt: timestamp('granted_at', { withTimezone: true }).notNull().defaultNow(),
});

export const assistantMessages = pgTable(
  'assistant_messages',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    sentAt: timestamp('sent_at', { withTimezone: true }).notNull(),
  },
  (table) => [index('assistant_messages_user_id_sent_at_idx').on(table.userId, table.sentAt)],
);
