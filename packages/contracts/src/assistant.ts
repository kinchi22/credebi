import { z } from 'zod';
import { accountIdSchema } from './accounts';
import { calendarDaySchema } from './calendar';
import { postedLineSchema, requestKeySchema, sideSchema } from './entries';
import { moneySchema } from './money';

export const assistantStateSchema = z.enum(['conversation', 'no_access', 'unavailable']);

export type AssistantState = z.infer<typeof assistantStateSchema>;

const MESSAGES_IN_A_CONVERSATION = 30;

const ENTRIES_IN_AN_ANSWER = 20;

const SAID_AND_ANSWERED = 2;

const SCREENS_IN_AN_ANSWER = 1;

const COMPONENTS_IN_A_SCREEN = 20;

export const ASSISTANT_LIMITS = {
  entries: ENTRIES_IN_AN_ANSWER,
  cards: MESSAGES_IN_A_CONVERSATION * ENTRIES_IN_AN_ANSWER,
  turns: MESSAGES_IN_A_CONVERSATION * (SAID_AND_ANSWERED + ENTRIES_IN_AN_ANSWER + SCREENS_IN_AN_ANSWER),
  components: COMPONENTS_IN_A_SCREEN,
  lines: 50,
  text: 5000,
  cardText: 400,
  message: 2000,
  messages: MESSAGES_IN_A_CONVERSATION,
  dailyMessages: 50,
  body: 1_000_000,
} as const;

const wordsSchema = z.string().max(ASSISTANT_LIMITS.text);

const cardTextSchema = z.string().max(ASSISTANT_LIMITS.cardText);

const conversationLineSchema = z.strictObject({
  account: accountIdSchema,
  side: sideSchema,
  amount: moneySchema,
});

const saidSchema = z.strictObject({ kind: z.literal('said'), text: wordsSchema.min(1) });

const answeredSchema = z.strictObject({ kind: z.literal('answered'), text: wordsSchema });

const cardStateSchema = z.enum(['open', 'posted', 'replaced']);

export type CardState = z.infer<typeof cardStateSchema>;

const proposedSchema = z.strictObject({
  kind: z.literal('proposed'),
  requestKey: requestKeySchema,
  state: cardStateSchema,
  day: calendarDaySchema,
  title: cardTextSchema,
  memo: cardTextSchema,
  lines: z.array(conversationLineSchema).max(ASSISTANT_LIMITS.lines),
});

const assistantPageSchema = z.enum([
  'entries',
  'entry_search',
  'income_statement',
  'income_statement_trend',
  'budget',
  'assets_and_liabilities',
  'assets_and_liabilities_trend',
  'assistant',
  'settings',
  'contact',
]);

export type AssistantPage = z.infer<typeof assistantPageSchema>;

export const CHOICE_OPTIONS = { fewest: 2, most: 6 } as const;

const shownSchema = z.strictObject({
  kind: z.literal('shown'),
  text: wordsSchema,
  accounts: z.array(accountIdSchema).max(CHOICE_OPTIONS.most),
  pages: z.array(assistantPageSchema).max(COMPONENTS_IN_A_SCREEN),
});

const conversationTurnSchema = z.discriminatedUnion('kind', [
  saidSchema,
  answeredSchema,
  proposedSchema,
  shownSchema,
]);

export type ConversationTurn = z.infer<typeof conversationTurnSchema>;

export const assistantConversationSchema = z.strictObject({
  today: calendarDaySchema,
  turns: z
    .array(conversationTurnSchema)
    .max(ASSISTANT_LIMITS.turns)
    .refine((turns) => turns.at(-1)?.kind === 'said')
    .refine((turns) => turns.filter((turn) => turn.kind === 'proposed').length <= ASSISTANT_LIMITS.cards),
});

export type AssistantConversationInput = z.infer<typeof assistantConversationSchema>;

export const assistantPostSchema = proposedSchema.omit({ kind: true, state: true });

export type AssistantPostInput = z.infer<typeof assistantPostSchema>;

export const assistantPostReplySchema = z.discriminatedUnion('outcome', [
  z.object({ outcome: z.literal('posted') }),
  z.object({ outcome: z.literal('already_posted') }),
  z.object({ outcome: z.literal('refused') }),
  z.object({ outcome: z.literal('failed') }),
  z.object({ outcome: z.literal('no_access') }),
  z.object({ outcome: z.literal('unavailable') }),
  z.object({ outcome: z.literal('signed_out') }),
]);

export type AssistantPostReply = z.infer<typeof assistantPostReplySchema>;

export const proposedEntrySchema = z.object({
  day: calendarDaySchema,
  title: z.string(),
  memo: z.string(),
  lines: z.array(postedLineSchema),
  requestKey: requestKeySchema,
});

export type ProposedEntry = z.infer<typeof proposedEntrySchema>;

const componentIdSchema = z.string().regex(/^[\p{XID_Start}_]\p{XID_Continue}*$/u);

const componentId = { id: componentIdSchema };

const screenWordsSchema = z.string().trim().min(1);

const bindingSchema = z.strictObject({ '@path': z.string() });

const chooseAccountSchema = z.strictObject({
  event: z.strictObject({
    name: z.literal('choose_account'),
    context: z.strictObject({ account: bindingSchema }),
  }),
});

const stackSchema = z.strictObject({
  ...componentId,
  component: z.literal('Stack'),
  children: z.array(componentIdSchema).min(1),
});

const saySchema = z.strictObject({ ...componentId, component: z.literal('Say'), text: screenWordsSchema });

const pageLinkSchema = z.strictObject({ ...componentId, component: z.literal('PageLink'), page: assistantPageSchema });

const accountChoiceOf = <Option extends z.ZodType>(option: Option) =>
  z.strictObject({
    ...componentId,
    component: z.literal('AccountChoice'),
    label: screenWordsSchema,
    options: z.array(option).min(CHOICE_OPTIONS.fewest).max(CHOICE_OPTIONS.most),
    value: bindingSchema,
    onChoose: chooseAccountSchema,
  });

const ACCOUNT_ALIAS_PATTERN = '^a[1-9][0-9]*$';

const accountAliasSchema = z.string().meta({
  pattern: ACCOUNT_ALIAS_PATTERN,
  description: 'The alias of an Account in the books, such as "a1". Never the Account\'s name.',
});

export const modelComponentSchema = z.discriminatedUnion('component', [
  stackSchema,
  saySchema,
  accountChoiceOf(accountAliasSchema),
  pageLinkSchema,
]);

export type ModelComponent = z.infer<typeof modelComponentSchema>;

const offeredAccountSchema = z.strictObject({ account: accountIdSchema, accountName: z.string() });

const screenComponentSchema = z.discriminatedUnion('component', [
  stackSchema,
  saySchema,
  accountChoiceOf(offeredAccountSchema),
  pageLinkSchema,
]);

export type ScreenComponent = z.infer<typeof screenComponentSchema>;

export const screenWords = (components: readonly ScreenComponent[]): string =>
  components
    .flatMap((component) => {
      if (component.component === 'Say') return [component.text];
      return component.component === 'AccountChoice' ? [component.label] : [];
    })
    .join('\n');

export const ASSISTANT_CATALOG_ID = 'https://credebi.vercel.app/a2ui/catalogs/assistant';

const surfaceSchema = z.strictObject({
  version: z.literal('1.0'),
  createSurface: z.strictObject({
    surfaceId: z.string().min(1),
    catalogId: z.literal(ASSISTANT_CATALOG_ID),
    components: z.array(screenComponentSchema).min(1),
  }),
});

export type Surface = z.infer<typeof surfaceSchema>;

export const assistantReplySchema = z.discriminatedUnion('outcome', [
  z.object({
    outcome: z.literal('answered'),
    text: z.string(),
    proposals: z.array(proposedEntrySchema),
    screen: surfaceSchema.nullable(),
  }),
  z.object({ outcome: z.literal('failed') }),
  z.object({ outcome: z.literal('no_access') }),
  z.object({ outcome: z.literal('unavailable') }),
  z.object({ outcome: z.literal('signed_out') }),
  z.object({ outcome: z.literal('too_large') }),
  z.object({ outcome: z.literal('message_too_long') }),
  z.object({ outcome: z.literal('conversation_full') }),
  z.object({ outcome: z.literal('daily_limit'), resumesAt: z.iso.datetime() }),
]);

export type AssistantReply = z.infer<typeof assistantReplySchema>;

const modelLineSchema = z.strictObject({
  account: accountAliasSchema,
  side: sideSchema,
  amount: moneySchema,
});

const newEntrySchema = z.strictObject({
  day: calendarDaySchema,
  title: z.string(),
  memo: z.string(),
  lines: z.array(modelLineSchema),
});

const replacingEntrySchema = z.strictObject({
  replaces: z.string(),
  ...newEntrySchema.partial().shape,
});

const modelEntrySchema = z.union([newEntrySchema, replacingEntrySchema]);

export type ModelEntry = z.infer<typeof modelEntrySchema>;

const proposeEntriesInputSchema = z.strictObject({ entries: z.array(modelEntrySchema).min(1) });

const modelTextSchema = z.strictObject({ type: z.literal('text'), text: z.string() });

const proposeEntriesCallSchema = z.strictObject({
  type: z.literal('tool_use'),
  name: z.literal('propose_entries'),
  input: proposeEntriesInputSchema,
});

const showScreenCallSchema = z.strictObject({
  type: z.literal('tool_use'),
  name: z.literal('show_screen'),
  input: z.strictObject({ components: z.array(z.unknown()) }),
});

const toolCallSchema = z.discriminatedUnion('name', [proposeEntriesCallSchema, showScreenCallSchema]);

export const modelAnswerSchema = z.object({
  stop_reason: z.enum(['end_turn', 'tool_use']),
  content: z.array(z.discriminatedUnion('type', [modelTextSchema, toolCallSchema])).min(1),
});

export type ModelAnswer = z.infer<typeof modelAnswerSchema>;

const MODEL_SCHEMA_KEYWORDS: ReadonlySet<string> = new Set([
  'type',
  'items',
  'anyOf',
  'enum',
  'const',
  'required',
  'additionalProperties',
  'format',
  'description',
]);

function strictSchemaOf(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(strictSchemaOf);
  if (typeof node !== 'object' || node === null) return node;
  return Object.fromEntries(
    Object.entries(node).flatMap(([key, value]): [string, unknown][] => {
      if (key === 'properties') {
        const named = Object.entries(value as object).map(([name, schema]) => [name, strictSchemaOf(schema)]);
        return [[key, Object.fromEntries(named)]];
      }
      if (key === 'oneOf') return [['anyOf', strictSchemaOf(value)]];
      const kept = MODEL_SCHEMA_KEYWORDS.has(key) || value === ACCOUNT_ALIAS_PATTERN;
      return kept ? [[key, strictSchemaOf(value)]] : [];
    }),
  );
}

export type ModelToolSchema = { type: 'object'; [keyword: string]: unknown };

const toolSchemaOf = (schema: z.ZodType): ModelToolSchema =>
  strictSchemaOf(z.toJSONSchema(schema, { io: 'input' })) as ModelToolSchema;

export const MODEL_TOOL_SCHEMAS = {
  propose_entries: toolSchemaOf(proposeEntriesInputSchema),
  show_screen: toolSchemaOf(z.strictObject({ components: z.array(modelComponentSchema) })),
};
