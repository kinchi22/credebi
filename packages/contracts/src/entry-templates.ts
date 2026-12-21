import { z } from 'zod';
import { accountIdSchema, type AccountId } from './accounts';
import { type Brand } from './brand';
import { domainError, type DomainError } from './errors';
import { ENTRY_FORM_FIELDS, amountTextSchema, sideSchema, type Side, type SubmittedFields } from './entries';
import { uuidV7Schema } from './id';
import { moneySchema, type Money } from './money';
import { err, ok, type Result } from './result';
import { entryFormModeSchema, type EntryFormMode } from './settings';

export type EntryTemplateId = Brand<string, 'EntryTemplateId'>;
export const entryTemplateIdSchema = uuidV7Schema.transform((id): EntryTemplateId => id as EntryTemplateId);

export const entryTemplateLineInputSchema = z.object({
  account: z.string(),
  side: sideSchema,
  amount: moneySchema.nullable(),
});

export type EntryTemplateLineInput = z.infer<typeof entryTemplateLineInputSchema>;

export const addEntryTemplateInputSchema = z.object({
  title: z.string(),
  memo: z.string(),
  lines: z.array(entryTemplateLineInputSchema),
});

export type AddEntryTemplateInput = z.infer<typeof addEntryTemplateInputSchema>;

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
});

export type EntryTemplateOutput = z.infer<typeof entryTemplateSchema>;

export const entryTemplatesSchema = z.array(entryTemplateSchema);

export function toEntryTemplate(template: {
  readonly id: EntryTemplateId;
  readonly title: string;
  readonly memo: string;
  readonly lines: readonly {
    readonly account: AccountId | null;
    readonly side: Side;
    readonly amount: Money | null;
  }[];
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
  };
}

const blankOrAmount = z.union([
  z.literal('').transform((): null => null),
  amountTextSchema.transform(Number).pipe(moneySchema),
]);

const multiLineTemplateFormSchema = z.object({
  title: z.string(),
  memo: z.string(),
  lines: z.array(
    z.object({
      account: z.string(),
      side: sideSchema,
      amount: blankOrAmount,
    }),
  ),
});

const twoLineTemplateFormSchema = z.object({
  title: z.string(),
  memo: z.string(),
  debitAccount: z.string(),
  creditAccount: z.string(),
  amount: blankOrAmount,
});

const refusedForm = (): Result<AddEntryTemplateInput, DomainError> =>
  err(domainError('INVALID_INPUT', 'The frequent entry form is incomplete or malformed.'));

function parseMultiLineTemplateForm(form: SubmittedFields): Result<AddEntryTemplateInput, DomainError> {
  const accounts = form.getAll(ENTRY_FORM_FIELDS.account);
  const sides = form.getAll(ENTRY_FORM_FIELDS.side);
  const amounts = form.getAll(ENTRY_FORM_FIELDS.amount);
  const lineCount = Math.max(accounts.length, sides.length, amounts.length);

  const parsed = multiLineTemplateFormSchema.safeParse({
    title: form.get(ENTRY_FORM_FIELDS.title),
    memo: form.get(ENTRY_FORM_FIELDS.memo),
    lines: Array.from({ length: lineCount }, (_, index) => ({
      account: accounts[index],
      side: sides[index],
      amount: amounts[index],
    })),
  });
  return parsed.success ? ok(parsed.data) : refusedForm();
}

function parseTwoLineTemplateForm(form: SubmittedFields): Result<AddEntryTemplateInput, DomainError> {
  const parsed = twoLineTemplateFormSchema.safeParse({
    title: form.get(ENTRY_FORM_FIELDS.title),
    memo: form.get(ENTRY_FORM_FIELDS.memo),
    debitAccount: form.get(ENTRY_FORM_FIELDS.debitAccount),
    creditAccount: form.get(ENTRY_FORM_FIELDS.creditAccount),
    amount: form.get(ENTRY_FORM_FIELDS.amount),
  });
  if (!parsed.success) return refusedForm();

  const { title, memo, debitAccount, creditAccount, amount } = parsed.data;
  return ok({
    title,
    memo,
    lines: [
      { account: debitAccount, side: 'debit', amount },
      { account: creditAccount, side: 'credit', amount },
    ],
  });
}

const PARSE_BY_MODE: Readonly<
  Record<EntryFormMode, (form: SubmittedFields) => Result<AddEntryTemplateInput, DomainError>>
> = {
  'two-line': parseTwoLineTemplateForm,
  'multi-line': parseMultiLineTemplateForm,
};

export function parseEntryTemplateForm(
  form: SubmittedFields,
): Result<AddEntryTemplateInput, DomainError> {
  const mode = entryFormModeSchema.safeParse(form.get(ENTRY_FORM_FIELDS.entryFormMode));
  return mode.success ? PARSE_BY_MODE[mode.data](form) : refusedForm();
}
