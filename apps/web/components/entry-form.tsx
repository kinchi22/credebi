'use client';

import { useTranslations } from 'next-intl';
import {
  ENTRY_FORM_FIELDS,
  type ChartOutput,
  type DomainErrorCode,
  type EntryFormMode,
  type PostedEntry,
  type OfferedTitle,
} from '@repo/contracts';
import { titleMatching } from '@repo/core/entries';
import { PANEL, PANEL_TITLE } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import {
  Fragment,
  startTransition,
  useActionState,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
  type SubmitEvent,
} from 'react';
import { useBrowserToday } from './use-browser-today';
import {
  CONTROL,
  DATE_CONTROL,
  DENSE_FIELD,
  ENTRY_FORM_FRAME,
  ENTRY_FORM_HEADING,
  FIELD_LABEL,
  PRIMARY_BUTTON,
} from './control-classes';
import { FORM_REFUSAL } from './text-classes';
import { TitleCombobox } from './title-combobox';
import { DayInput } from './day-input';
import { hasOneLinePerSide } from './entry-lines';
import { PrototypeEntryTemplates } from './prototype-entry-templates';
import { FormLock, useFormLocked } from './use-form-lock';
import { useLeaveGuard, useUnsavedInput } from './leave-guard';
import { TYPED_DIGITS_ATTRIBUTE } from './digit-field';
import { currentEntries, holdsUnsavedInput, startingEntries, type CurrentField, type FormInput } from './unsaved-input';

export type EntryFormState =
  | { readonly outcome: 'idle' }
  | { readonly outcome: 'saved' }
  | { readonly outcome: 'rejected'; readonly code: DomainErrorCode };

type EntryFormAction = (previous: EntryFormState, form: FormData) => Promise<EntryFormState>;

export type EditedEntry = {
  readonly entry: PostedEntry;
  readonly titleId: string;
  readonly onSaved: (form: HTMLFormElement | null) => void;
};

export type EntryFormProps = {
  readonly action: EntryFormAction;
  readonly chart: ChartOutput;
  readonly titles: readonly OfferedTitle[];
  readonly editing?: EditedEntry | undefined;
};

export type TitleChoice = {
  readonly onChoose: (title: OfferedTitle) => void;
  readonly onType?: () => void;
  readonly notice?: ReactNode;
};

export type EntryFormParts = {
  readonly id: string;
  readonly day: string | undefined;
  readonly entry: PostedEntry | undefined;
  readonly matchedTitle: OfferedTitle | undefined;
  readonly heading: (title: TitleChoice) => ReactNode;
  readonly refusal: ReactNode;
  readonly submitButton: SubmitButton;
};

export type SubmitButton = (
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void,
) => ReactNode;

type EntryFormShellProps = EntryFormProps & {
  readonly mode: EntryFormMode;
  readonly children: (parts: EntryFormParts) => ReactNode;
};

type ShellState = {
  readonly result: EntryFormState;
  readonly resetKey: number;
  readonly keptDay: string | undefined;
};

const IDLE: ShellState = { result: { outcome: 'idle' }, resetKey: 0, keptDay: undefined };

const NOTHING_TYPED: FormInput = { entries: [], typed: [], chosen: [] };

export const CHOSEN_ACCOUNT_ATTRIBUTE = 'data-chosen-account';

function startingInput(form: HTMLFormElement | null): FormInput {
  if (form === null) {
    return NOTHING_TYPED;
  }
  const inputs = [...form.elements].filter((element) => element instanceof HTMLInputElement);
  return {
    entries: startingEntries(inputs),
    typed: [...form.querySelectorAll<HTMLInputElement>(`[${TYPED_DIGITS_ATTRIBUTE}]`)].map(
      (field) => [field.getAttribute(TYPED_DIGITS_ATTRIBUTE) ?? '', field.defaultValue] as const,
    ),
    chosen: [],
  };
}

const currentFieldOf = (element: Element): CurrentField | undefined =>
  element instanceof HTMLInputElement || element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement
    ? {
        name: element.name,
        type: element.type,
        value: element.value,
        checked: element instanceof HTMLInputElement && element.checked,
      }
    : undefined;

export function inputOf(form: HTMLFormElement | null): FormInput {
  if (form === null) {
    return NOTHING_TYPED;
  }
  return {
    entries: currentEntries([...form.elements].flatMap((element) => currentFieldOf(element) ?? [])),
    typed: [...form.querySelectorAll<HTMLInputElement>(`[${TYPED_DIGITS_ATTRIBUTE}]`)].map(
      (field) => [field.getAttribute(TYPED_DIGITS_ATTRIBUTE) ?? '', field.value] as const,
    ),
    chosen: [...form.querySelectorAll(`[${CHOSEN_ACCOUNT_ATTRIBUTE}]`)].map(
      (mark) => mark.getAttribute(CHOSEN_ACCOUNT_ATTRIBUTE) ?? '',
    ),
  };
}

type Translate = ReturnType<typeof useTranslations<never>>;

type EntryFormRefusal = 'unbalanced' | 'unavailable' | 'signedOut' | 'titleTooLong' | 'memoTooLong';

const ENTRY_FORM_REFUSAL: Readonly<Record<DomainErrorCode, EntryFormRefusal | undefined>> = {
  UNBALANCED: 'unbalanced',
  INVALID_INPUT: undefined,
  NOT_FOUND: undefined,
  CONFLICT: 'unavailable',
  DEPENDENCY_UNAVAILABLE: 'unavailable',
  UNAUTHENTICATED: 'signedOut',
  NAME_TAKEN: undefined,
  IN_USE: undefined,
  TITLE_TOO_LONG: 'titleTooLong',
  MEMO_TOO_LONG: 'memoTooLong',
  MESSAGE_TOO_LONG: undefined,
};

const INVALID = {
  'two-line': 'twoLineForm.invalid',
  'multi-line': 'multiLineForm.invalid',
} as const satisfies Readonly<Record<EntryFormMode, string>>;

const newEntryRefusal =
  (t: Translate, mode: EntryFormMode) =>
  (code: DomainErrorCode): string => {
    const refusal = ENTRY_FORM_REFUSAL[code];
    return refusal === undefined ? t(INVALID[mode]) : t(`entryForm.${refusal}`);
  };

type FormVariant = {
  readonly entry: PostedEntry | undefined;
  readonly labelledBy: string | undefined;
  readonly frame: string;
  readonly submit: string;
  readonly pending: string;
  readonly refusal: (code: DomainErrorCode) => string;
  readonly entryDate: string | undefined;
  readonly onSaved: (form: HTMLFormElement | null) => void;
};

const resetForm = (form: HTMLFormElement | null): void => {
  form?.reset();
};

function variantFor(
  t: Translate,
  mode: EntryFormMode,
  editing: EditedEntry | undefined,
  today: string | undefined,
  keptDay: string | undefined,
): FormVariant {
  if (editing === undefined) {
    return {
      entry: undefined,
      labelledBy: undefined,
      frame: PANEL,
      submit: t('entryForm.submit'),
      pending: t('entryForm.pending'),
      refusal: newEntryRefusal(t, mode),
      entryDate: keptDay ?? today,
      onSaved: resetForm,
    };
  }
  return {
    entry: editing.entry,
    labelledBy: editing.titleId,
    frame: '',
    submit: t('editEntry.save'),
    pending: t('editEntry.pending'),
    refusal: (code) => t(`editEntry.refusals.${code}`),
    entryDate: editing.entry.entryDate,
    onSaved: editing.onSaved,
  };
}

export const ENTRY_FORM_GRID =
  'grid items-start gap-6 wide:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] split:grid-cols-[25rem_minmax(0,1fr)]';

type AmountInputProps = {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly onAmountChange?: (amount: string) => void;
};

export function AmountInput({
  id,
  label,
  value,
  onAmountChange,
}: AmountInputProps): ReactNode {
  const locked = useFormLocked();
  return (
    <input
      id={id}
      aria-label={label}
      name={ENTRY_FORM_FIELDS.amount}
      value={value}
      onChange={
        onAmountChange === undefined
          ? undefined
          : (event) => {
              onAmountChange(event.target.value);
            }
      }
      type="text"
      inputMode="numeric"
      pattern="[0-9]+"
      required
      disabled={locked}
      className={`${CONTROL} w-full min-w-0 text-right ${typeClasses.figure}`}
    />
  );
}

function useUntilReset<Value>(
  resetKey: number,
  initial: Value,
): readonly [Value, (value: Value) => void] {
  const [changed, setChanged] = useState<{ readonly resetKey: number; readonly value: Value }>();
  return [
    changed?.resetKey === resetKey ? changed.value : initial,
    (value) => {
      setChanged({ resetKey, value });
    },
  ];
}

export function EntryFormShell({
  action,
  chart,
  titles,
  editing,
  mode,
  children,
}: EntryFormShellProps): ReactNode {
  const t = useTranslations();
  const [{ result: state, resetKey, keptDay }, submitAction, pending] = useActionState(
    async (previous: ShellState, fields: FormData): Promise<ShellState> => {
      const result = await action(previous.result, fields);
      if (result.outcome !== 'saved') {
        return { ...previous, result };
      }
      const savedDay = fields.get(ENTRY_FORM_FIELDS.entryDate);
      return {
        result,
        resetKey: previous.resetKey + 1,
        keptDay: typeof savedDay === 'string' ? savedDay : previous.keptDay,
      };
    },
    IDLE,
  );
  const form = useRef<HTMLFormElement>(null);
  const id = useId();
  const today = useBrowserToday();

  const [picked, setPicked] = useUntilReset<{ readonly entry: PostedEntry; readonly turn: number } | undefined>(resetKey, undefined);
  const [tooManyLines, setTooManyLines] = useUntilReset(resetKey, false);
  const base = variantFor(t, mode, editing, today, keptDay);
  const variant = picked === undefined ? base : { ...base, entry: picked.entry };
  const [day, setDay] = useUntilReset(resetKey, variant.entryDate);
  const [typedTitle, setTypedTitle] = useUntilReset(resetKey, variant.entry?.title ?? '');
  const matchedTitle = titleMatching(titles, typedTitle);
  const { onSaved } = variant;
  const { settle } = useLeaveGuard();
  useEffect(() => {
    if (state.outcome === 'saved') {
      onSaved(form.current);
      settle();
    }
  }, [state, onSaved, settle]);

  const fresh = useRef<FormInput>(NOTHING_TYPED);
  useEffect(() => {
    fresh.current = startingInput(form.current);
  }, [resetKey]);
  const filledDay = variant.entryDate ?? '';

  const addingEntry = editing === undefined;
  const unsaved = useMemo(
    () =>
      addingEntry
        ? {
            kind: 'newEntry' as const,
            dirty: () =>
              holdsUnsavedInput(fresh.current, inputOf(form.current), ENTRY_FORM_FIELDS.entryDate, filledDay),
          }
        : undefined,
    [addingEntry, filledDay],
  );
  useUnsavedInput(unsaved);
  const focusedBeforeSaving = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (state.outcome === 'rejected' && document.activeElement === document.body) {
      focusedBeforeSaving.current?.focus();
    }
  }, [state]);

  const submit = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const focused = document.activeElement;
    focusedBeforeSaving.current =
      focused instanceof HTMLElement && event.currentTarget.contains(focused) ? focused : null;
    startTransition(() => {
      submitAction(fields);
    });
  };

  const chosenTitle =
    (choice: TitleChoice) =>
    (chosen: string): void => {
      setTypedTitle(chosen);
      const offered = titleMatching(titles, chosen);
      if (offered !== undefined) {
        choice.onChoose(offered);
      }
    };

  const heading = (choice: TitleChoice): ReactNode => (
    <>
      {variant.labelledBy === undefined ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id={`${id}-title`} className={PANEL_TITLE}>
            {t('entryForm.title')}
          </h2>
          <PrototypeEntryTemplates
            chart={chart}
            titles={titles}
            onPick={(entry) => {
              if (mode === 'two-line' && !hasOneLinePerSide(entry)) {
                setTooManyLines(true);
                return;
              }
              setTooManyLines(false);
              setTypedTitle(entry.title);
              setPicked({ entry, turn: (picked?.turn ?? 0) + 1 });
              setTimeout(() => {
                const amounts = [...(form.current?.querySelectorAll<HTMLInputElement>('input[name="amount"]') ?? [])];
                const target = amounts.find((each) => each.value === '');
                (target ?? form.current?.querySelector<HTMLButtonElement>('button[type="submit"]'))?.focus();
              }, 50);
            }}
          />
          {tooManyLines ? <p className={`basis-full text-warning ${typeClasses['body-dense']}`}>여러 줄 모드가 필요합니다</p> : null}
        </div>
      ) : null}

      <div className={ENTRY_FORM_HEADING}>
        <div className={DENSE_FIELD}>
          <label htmlFor={`${id}-date`} className={FIELD_LABEL}>{t('entryForm.date')}</label>
          <DayInput
            id={`${id}-date`}
            name={ENTRY_FORM_FIELDS.entryDate}
            day={day ?? ''}
            onDay={setDay}
            required
            className={DATE_CONTROL}
          />
        </div>
        <div className="flex min-w-0 grow flex-col gap-1">
          <TitleCombobox
            id={`${id}-entry-title`}
            name={ENTRY_FORM_FIELDS.title}
            label={t('entryForm.entryTitle')}
            defaultValue={variant.entry?.title}
            titles={titles.map(({ title }) => title)}
            onChoose={chosenTitle(choice)}
            onType={(title) => {
              setTypedTitle(title);
              choice.onType?.();
            }}
          />
          {choice.notice}
        </div>
        <div className={`${DENSE_FIELD} basis-full wide:col-span-full`}>
          <label htmlFor={`${id}-memo`} className={FIELD_LABEL}>{t('entryForm.memo')}</label>
          <input
            id={`${id}-memo`}
            name={ENTRY_FORM_FIELDS.memo}
            type="text"
            defaultValue={variant.entry?.memo}
            disabled={pending}
            className={CONTROL}
          />
        </div>
      </div>
    </>
  );

  const refusal =
    state.outcome === 'rejected' ? (
      <p role="alert" className={FORM_REFUSAL}>
        {variant.refusal(state.code)}
      </p>
    ) : null;

  const submitButton: SubmitButton = (onClick) => (
    <button
      type="submit"
      disabled={pending}
      onClick={onClick}
      className={`shrink-0 ${PRIMARY_BUTTON}`}
    >
      {pending ? variant.pending : variant.submit}
    </button>
  );

  return (
    <form
      ref={form}
      aria-labelledby={variant.labelledBy ?? `${id}-title`}
      onSubmit={submit}
      className={`${ENTRY_FORM_FRAME} ${variant.frame}`}
    >
      <input type="hidden" name={ENTRY_FORM_FIELDS.entryFormMode} value={mode} />

      <FormLock value={pending}>
        <Fragment key={`${String(resetKey)}-${String(picked?.turn ?? 0)}`}>
          {children({ id, day, entry: variant.entry, matchedTitle, heading, refusal, submitButton })}
        </Fragment>
      </FormLock>
    </form>
  );
}
