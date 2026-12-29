import { z } from 'zod';
import { accountIdSchema } from './accounts';
import { calendarDaySchema } from './calendar';
import { postedLineSchema, sideSchema } from './entries';
import { MESSAGE_MAX_LENGTH } from './message-to-the-owner';
import { moneySchema } from './money';

export const assistantStateSchema = z.enum(['conversation', 'no_access', 'unavailable']);

export type AssistantState = z.infer<typeof assistantStateSchema>;

export const ASSISTANT_LIMITS = {
  turns: 200,
  cards: 100,
  lines: 50,
  text: MESSAGE_MAX_LENGTH,
  cardText: 400,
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

const proposedSchema = z.strictObject({
  kind: z.literal('proposed'),
  day: calendarDaySchema,
  title: cardTextSchema,
  memo: cardTextSchema,
  lines: z.array(conversationLineSchema).max(ASSISTANT_LIMITS.lines),
});

const conversationTurnSchema = z.discriminatedUnion('kind', [saidSchema, answeredSchema, proposedSchema]);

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

export const proposedEntrySchema = z.object({
  day: calendarDaySchema,
  title: z.string(),
  memo: z.string(),
  lines: z.array(postedLineSchema),
});

export type ProposedEntry = z.infer<typeof proposedEntrySchema>;

export const assistantReplySchema = z.discriminatedUnion('outcome', [
  z.object({ outcome: z.literal('answered'), text: z.string(), proposals: z.array(proposedEntrySchema) }),
  z.object({ outcome: z.literal('failed') }),
  z.object({ outcome: z.literal('no_access') }),
  z.object({ outcome: z.literal('unavailable') }),
  z.object({ outcome: z.literal('signed_out') }),
]);

export type AssistantReply = z.infer<typeof assistantReplySchema>;

const modelLineSchema = z.strictObject({
  account: z.string(),
  side: sideSchema,
  amount: moneySchema,
});

const modelEntrySchema = z.strictObject({
  day: calendarDaySchema,
  title: z.string(),
  memo: z.string(),
  lines: z.array(modelLineSchema).max(ASSISTANT_LIMITS.lines),
  replaces: z.string().optional(),
});

export type ModelEntry = z.infer<typeof modelEntrySchema>;

const proposeEntriesInputSchema = z.strictObject({ entries: z.array(modelEntrySchema).min(1) });

const modelTextSchema = z.strictObject({ type: z.literal('text'), text: z.string() });

const proposeEntriesCallSchema = z.strictObject({
  type: z.literal('tool_use'),
  name: z.literal('propose_entries'),
  input: proposeEntriesInputSchema,
});

export const modelAnswerSchema = z.object({
  stop_reason: z.enum(['end_turn', 'tool_use']),
  content: z.array(z.discriminatedUnion('type', [modelTextSchema, proposeEntriesCallSchema])).min(1),
});

export type ModelAnswer = z.infer<typeof modelAnswerSchema>;
