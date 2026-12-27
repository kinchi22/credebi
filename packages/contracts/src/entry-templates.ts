import { z } from 'zod';
import { accountIdSchema, insertedAt, type AccountId } from './accounts';
import { type Brand } from './brand';
import { calendarDaySchema } from './calendar';
import { domainError, type DomainError } from './errors';
import {
  ENTRY_FORM_FIELDS,
  rawFormLines,
  sideSchema,
  typedAmountSchema,
  type Side,
  type SubmittedFields,
} from './entries';
import { uuidV7Schema } from './id';
import { moneySchema, type Money } from './money';
import { err, ok, type Result } from './result';
import { entryFormModeSchema } from './settings';

export type EntryTemplateId = Brand<string, 'EntryTemplateId'>;
export const entryTemplateIdSchema = uuidV7Schema.transform((id): EntryTemplateId => id as EntryTemplateId);

export const entryTemplateLineInputSchema = z.object({
  account: z.string(),
  side: sideSchema,
  amount: moneySchema.nullable(),
});

export type EntryTemplateLineInput = z.infer<typeof entryTemplateLineInputSchema>;

export const repeatEverySchema = z.enum(['month', 'year']);

export type RepeatEvery = z.infer<typeof repeatEverySchema>;

export const weekendSchema = z.enum(['stay', 'before', 'after']);

export type Weekend = z.infer<typeof weekendSchema>;

export const repeatRuleSchema = z.object({
  every: repeatEverySchema,
  firstDay: calendarDaySchema,
  monthEnd: z.boolean(),
  weekend: weekendSchema,
});

export type RepeatRule = z.infer<typeof repeatRuleSchema>;

export const NO_REPEAT = 'none';

export const REPEAT_FORM_FIELDS = {
  every: 'repeatEvery',
  firstDay: 'repeatFirstDay',
  monthEnd: 'repeatMonthEnd',
  weekend: 'repeatWeekend',
} as const;

export const addEntryTemplateInputSchema = z.object({
  title: z.string(),
  memo: z.string(),
  lines: z.array(entryTemplateLineInputSchema),
  repeat: repeatRuleSchema.nullable(),
});

export type AddEntryTemplateInput = z.infer<typeof addEntryTemplateInputSchema>;

export const editEntryTemplateInputSchema = addEntryTemplateInputSchema.extend({
  id: entryTemplateIdSchema,
});

export type EditEntryTemplateInput = z.infer<typeof editEntryTemplateInputSchema>;

export const deleteEntryTemplateInputSchema = z.object({
  id: entryTemplateIdSchema,
});

export type DeleteEntryTemplateInput = z.infer<typeof deleteEntryTemplateInputSchema>;

export const moveEntryTemplateInputSchema = z.object({
  id: entryTemplateIdSchema,
  before: entryTemplateIdSchema.nullable(),
});

export type MoveEntryTemplateInput = z.infer<typeof moveEntryTemplateInputSchema>;

export function placedInTemplates<Template extends { readonly id: EntryTemplateId }>(
  templates: readonly Template[],
  { id, before }: MoveEntryTemplateInput,
): Template[] | undefined {
  const taken = templates.find((template) => template.id === id);
  if (taken === undefined) {
    return undefined;
  }
  if (before === id) {
    return [...templates];
  }
  const rest = templates.filter((template) => template.id !== id);
  const at = before === null ? rest.length : rest.findIndex((template) => template.id === before);
  return at < 0 ? undefined : insertedAt(rest, at, taken);
}

export const movedInTemplates = <Template extends { readonly id: EntryTemplateId }>(
  templates: readonly Template[],
  move: MoveEntryTemplateInput,
): Template[] => placedInTemplates(templates, move) ?? [...templates];

export const entryTemplateLineSchema = z.object({
  account: accountIdSchema.nullable(),
  side: sideSchema,
  amount: moneySchema.nullable(),
});

export type EntryTemplateLineOutput = z.infer<typeof entryTemplateLineSchema>;

export const entryTemplateSchema = z.object({
  id: entryTemplateIdSchema,
  title: z.string(),
  memo: z.string(),
  lines: z.array(entryTemplateLineSchema),
  repeat: repeatRuleSchema.nullable(),
});

export type EntryTemplateOutput = z.infer<typeof entryTemplateSchema>;

export const listedEntryTemplateSchema = entryTemplateSchema.extend({
  latestEntryDay: calendarDaySchema.nullable(),
});

export type ListedEntryTemplateOutput = z.infer<typeof listedEntryTemplateSchema>;

export const entryTemplatesSchema = z.array(listedEntryTemplateSchema);

export const toListedEntryTemplate = (
  template: Parameters<typeof toEntryTemplate>[0] & { readonly latestEntryDay: string | null },
): ListedEntryTemplateOutput => ({ ...toEntryTemplate(template), latestEntryDay: template.latestEntryDay });

export function toEntryTemplate(template: {
  readonly id: EntryTemplateId;
  readonly title: string;
  readonly memo: string;
  readonly lines: readonly {
    readonly account: AccountId | null;
    readonly side: Side;
    readonly amount: Money | null;
  }[];
  readonly repeat: RepeatRule | null;
}): EntryTemplateOutput {
  return {
    id: template.id,
    title: template.title,
    memo: template.memo,
    lines: template.lines.map((line) => ({
      account: line.account,
      side: line.side,
      amount: line.amount,
    })),
    repeat: template.repeat,
  };
}

const templateFormSchema = z.object({
  title: z.string(),
  memo: z.string(),
  lines: z.array(
    z.object({
      account: z.string(),
      side: sideSchema,
      amount: z.unknown(),
    }),
  ),
});

const refusedForm = (): Result<AddEntryTemplateInput, DomainError> =>
  err(domainError('INVALID_INPUT', 'The frequent entry form is incomplete or malformed.'));

const badAmount = (): Result<AddEntryTemplateInput, DomainError> =>
  err(
    domainError(
      'INVALID_AMOUNT',
      'An amount, when given, must be a whole number of digits greater than zero.',
    ),
  );

const blankOrTypedAmount = z.union([z.literal('').transform((): null => null), typedAmountSchema]);

function repeatOfForm(form: SubmittedFields): Result<RepeatRule | null, DomainError> {
  const every = form.get(REPEAT_FORM_FIELDS.every);
  if (every === undefined || every === null || every === NO_REPEAT) {
    return ok(null);
  }
  const rule = repeatRuleSchema.safeParse({
    every,
    firstDay: form.get(REPEAT_FORM_FIELDS.firstDay),
    monthEnd: form.get(REPEAT_FORM_FIELDS.monthEnd) === 'true',
    weekend: form.get(REPEAT_FORM_FIELDS.weekend),
  });
  return rule.success
    ? ok(rule.data)
    : err(domainError('INVALID_INPUT', 'The repeat of the frequent entry is incomplete or malformed.'));
}

export function parseEntryTemplateForm(
  form: SubmittedFields,
): Result<AddEntryTemplateInput, DomainError> {
  const mode = entryFormModeSchema.safeParse(form.get(ENTRY_FORM_FIELDS.entryFormMode));
  if (!mode.success) {
    return refusedForm();
  }
  const parsed = templateFormSchema.safeParse({
    title: form.get(ENTRY_FORM_FIELDS.title),
    memo: form.get(ENTRY_FORM_FIELDS.memo),
    lines: rawFormLines[mode.data](form),
  });
  if (!parsed.success) {
    return refusedForm();
  }
  const repeat = repeatOfForm(form);
  if (!repeat.ok) {
    return repeat;
  }
  const lines: EntryTemplateLineInput[] = [];
  for (const { account, side, amount } of parsed.data.lines) {
    const typed = blankOrTypedAmount.safeParse(amount);
    if (!typed.success) {
      return badAmount();
    }
    lines.push({ account, side, amount: typed.data });
  }
  return ok({ title: parsed.data.title, memo: parsed.data.memo, lines, repeat: repeat.value });
}
