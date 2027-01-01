'use client';

import { useTranslations } from 'next-intl';
import {
  ENTRY_FORM_FIELDS,
  REPEAT_FORM_FIELDS,
  type AccountId,
  type ChartOutput,
  type DomainErrorCode,
  type EntryFormMode,
  type PostedEntry,
  type OfferedTitle,
} from '@repo/contracts';
import { titleMatching, type DayRange } from '@repo/core/entries';
import { ENTRY_TEMPLATE_LIMIT } from '@repo/core/entry-templates';
import { PANEL, PANEL_TITLE, ResetIcon } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import {
  Fragment,
  startTransition,
  useActionState,
  useEffect,
  useId,
  useMemo,
  useContext,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
  type Ref,
  type SubmitEvent,
} from 'react';
import { flushSync } from 'react-dom';
import { answerOf, type EntryFormAction, type EntryFormState } from './entry-form-answer';
import { useBrowserToday } from './use-browser-today';
import { holdsExpression } from './calculated-amount';
import {
  CONTROL,
  DATE_CONTROL,
  DENSE_FIELD,
  ENTRY_FORM_FRAME,
  ENTRY_FORM_HEADING,
  FIELD_LABEL,
  ICON_CONTROL,
  PRIMARY_BUTTON,
} from './control-classes';
import { FORM_REFUSAL } from './text-classes';
import { TitleCombobox } from './title-combobox';
import { DayInput } from './day-input';
import { fillFromTemplate, type TemplateFill } from './entry-template-fill';
import { FrequentEntriesButton } from './frequent-entries-button';
import { TemplateFillerContext, type TemplateFiller } from './frequent-entries-context';
import { NeedsMultiLineMark } from './needs-multi-line-mark';
import { noticeOfFill, type TemplateNotice } from './template-notice';
import { holdsOwnInput } from './template-fill-question';
import { HeldUntilHydrated } from './held-until-hydrated';
import { RepeatFields, type RepeatDraft } from './repeat-fields';
import { RepeatedEntryDialog } from './repeated-entry-dialog';
import { FormLock } from './use-form-lock';
import { useLeaveGuard, useUnsavedInput } from './leave-guard';
import { TYPED_DIGITS_ATTRIBUTE } from './digit-field';
import { type EditableEntry } from './entry-lines';
import { currentEntries, holdsUnsavedInput, startingEntries, type CurrentField, type FormInput } from './unsaved-input';

export type { EntryFormAction, EntryFormState } from './entry-form-answer';

export type EditedEntry = {
  readonly entry: EditableEntry;
  readonly titleId: string;
  readonly onSaved: (form: HTMLFormElement | null) => void;
};

export type TemplateBeingSaved = Omit<EditedEntry, 'entry'> & {
  readonly template?: FilledByTemplate | undefined;
  readonly entry?: PostedEntry | undefined;
  readonly repeat: RepeatDraft;
};

export type EntryFormProps = {
  readonly action: EntryFormAction;
  readonly chart: ChartOutput;
  readonly titles: readonly OfferedTitle[];
  readonly editing?: EditedEntry | undefined;
  readonly templating?: TemplateBeingSaved | undefined;
  readonly possibleDays?: DayRange | undefined;
};

export type TitleChoice = {
  readonly onChoose: (title: OfferedTitle) => void;
  readonly onType?: () => void;
  readonly notice?: ReactNode;
};

export type FilledByTemplate = Extract<TemplateFill, { readonly outcome: 'filled' }>;

export type EntryFormParts = {
  readonly id: string;
  readonly filled: FilledByTemplate | undefined;
  readonly day: string | undefined;
  readonly offeredDays: string | DayRange | undefined;
  readonly entry: EditableEntry | undefined;
  readonly hasDay: boolean;
  readonly matchedTitle: OfferedTitle | undefined;
  readonly heading: (title: TitleChoice) => ReactNode;
  readonly refusal: ReactNode;
  readonly submitButton: SubmitButton;
  readonly submitSteps: Ref<SubmitSteps>;
  readonly amountsOptional: boolean;
  readonly keptAccounts: readonly AccountId[];
};

export type SubmitSteps = {
  readonly calculate: () => void;
  readonly fill?: () => void;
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

const RESET = 'reset';

const startedAfresh = (
  previous: ShellState,
  result: EntryFormState,
  keptDay: string | undefined,
): ShellState => ({ result, resetKey: previous.resetKey + 1, keptDay });

const NO_ACCOUNTS: readonly AccountId[] = [];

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
  LIMIT_REACHED: undefined,
  INVALID_AMOUNT: undefined,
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
  readonly entry: EditableEntry | undefined;
  readonly labelledBy: string | undefined;
  readonly frame: string;
  readonly submit: string;
  readonly pending: string;
  readonly refusal: (code: DomainErrorCode) => string;
  readonly entryDate: string | undefined;
  readonly onSaved: (form: HTMLFormElement | null) => void;
  readonly adding: boolean;
  readonly hasDay: boolean;
  readonly heading: string;
  readonly browserChecks: boolean;
  readonly amountsOptional: boolean;
  readonly template: FilledByTemplate | undefined;
};

const resetForm = (form: HTMLFormElement | null): void => {
  form?.reset();
};

const templateRefusal =
  (t: Translate) =>
  (code: DomainErrorCode): string =>
    code === 'LIMIT_REACHED'
      ? t('entryTemplates.limitReached', { limit: String(ENTRY_TEMPLATE_LIMIT) })
      : t(`entryTemplates.refusals.${code}`);

function variantFor(
  t: Translate,
  mode: EntryFormMode,
  editing: EditedEntry | undefined,
  templating: TemplateBeingSaved | undefined,
  today: string | undefined,
  keptDay: string | undefined,
): FormVariant {
  if (templating !== undefined) {
    return {
      entry: templating.entry,
      labelledBy: templating.titleId,
      frame: '',
      submit: t('entryTemplates.save'),
      pending: t('entryTemplates.pending'),
      refusal: templateRefusal(t),
      entryDate: today,
      onSaved: templating.onSaved,
      adding: false,
      hasDay: false,
      heading: 'flex flex-col gap-3',
      browserChecks: false,
      amountsOptional: true,
      template: templating.template,
    };
  }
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
      adding: true,
      hasDay: true,
      heading: ENTRY_FORM_HEADING,
      browserChecks: true,
      amountsOptional: false,
      template: undefined,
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
    adding: false,
    hasDay: true,
    heading: ENTRY_FORM_HEADING,
    browserChecks: true,
    amountsOptional: false,
    template: undefined,
  };
}

export const ENTRY_FORM_GRID =
  'grid items-start gap-6 wide:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] split:grid-cols-[25rem_minmax(0,1fr)]';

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
  templating,
  possibleDays,
  mode,
  children,
}: EntryFormShellProps): ReactNode {
  const t = useTranslations();
  const save = async (previous: ShellState, fields: FormData): Promise<ShellState> => {
    if (holdsExpression(fields.getAll(ENTRY_FORM_FIELDS.amount))) {
      return { ...previous, result: { outcome: 'rejected', code: 'INVALID_AMOUNT' } };
    }
    const result = await answerOf(action, previous.result, fields);
    if (result.outcome !== 'saved' || editing !== undefined) {
      return { ...previous, result };
    }
    const savedDay = fields.get(ENTRY_FORM_FIELDS.entryDate);
    return startedAfresh(previous, result, typeof savedDay === 'string' ? savedDay : previous.keptDay);
  };
  const [{ result: state, resetKey, keptDay }, submitAction, pending] = useActionState(
    (previous: ShellState, fields: FormData | typeof RESET): ShellState | Promise<ShellState> =>
      fields === RESET ? startedAfresh(previous, IDLE.result, undefined) : save(previous, fields),
    IDLE,
  );
  const busy = pending || (editing !== undefined && state.outcome === 'saved');
  const form = useRef<HTMLFormElement>(null);
  const id = useId();
  const today = useBrowserToday();

  const variant = variantFor(t, mode, editing, templating, today, keptDay);
  const [day, setDay] = useUntilReset(resetKey, variant.entryDate);
  const [typedTitle, setTypedTitle] = useUntilReset(resetKey, variant.entry?.title ?? variant.template?.title ?? '');
  const matchedTitle = titleMatching(titles, typedTitle);
  const [filling, setFilling] = useUntilReset<
    { readonly count: number; readonly fill: FilledByTemplate } | undefined
  >(resetKey, undefined);
  const [templateNotice, setTemplateNotice] = useUntilReset<TemplateNotice | undefined>(resetKey, undefined);
  const filled = filling?.fill ?? variant.template;
  const { onSaved } = variant;
  const { settle, ask } = useLeaveGuard();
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
  const lastFilled = useRef<FormInput | undefined>(undefined);
  useEffect(() => {
    lastFilled.current = filling === undefined ? undefined : inputOf(form.current);
  }, [filling, resetKey]);
  useEffect(() => {
    if (filling === undefined) {
      return;
    }
    const blank = [
      ...(form.current?.querySelectorAll<HTMLInputElement>(`input[name="${ENTRY_FORM_FIELDS.amount}"]`) ?? []),
    ].find((amount) => amount.value === '');
    (blank ?? form.current?.querySelector<HTMLButtonElement>('button[type="submit"]'))?.focus();
  }, [filling]);
  const filledDay = variant.entryDate ?? '';

  const addingEntry = variant.adding;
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
  const [holdsChange, setHoldsChange] = useState(false);
  useEffect(() => {
    const element = form.current;
    if (element === null || !addingEntry) {
      return undefined;
    }
    const look = (): void => {
      setHoldsChange(
        holdsUnsavedInput(fresh.current, inputOf(element), ENTRY_FORM_FIELDS.entryDate, today ?? ''),
      );
    };
    const lookAfterReactHandlesTheInput = (): void => {
      setTimeout(look);
    };
    const rendered = new MutationObserver(look);
    rendered.observe(element, { subtree: true, childList: true, attributes: true });
    element.addEventListener('input', lookAfterReactHandlesTheInput);
    look();
    return () => {
      rendered.disconnect();
      element.removeEventListener('input', lookAfterReactHandlesTheInput);
    };
  }, [addingEntry, today, resetKey]);
  const resettable = holdsChange || state.outcome === 'rejected' || templateNotice !== undefined;
  const reset = (): void => {
    flushSync(() => {
      submitAction(RESET);
    });
    document.getElementById(`${id}-entry-title`)?.focus();
  };
  const registerFiller = useContext(TemplateFillerContext);
  const fillFrom: TemplateFiller = (template, occurrenceDay) => {
    if (pending) {
      return;
    }
    const result = fillFromTemplate(mode, template, chart);
    if (result.outcome === 'needs-multi-line') {
      setTemplateNotice(noticeOfFill(mode, template.title, result));
      return;
    }
    const apply = (): void => {
      setTemplateNotice(noticeOfFill(mode, template.title, result));
      setTypedTitle(result.title);
      if (occurrenceDay !== undefined) {
        setDay(occurrenceDay);
      }
      setFilling({ count: (filling?.count ?? 0) + 1, fill: result });
    };
    if (holdsOwnInput(fresh.current, lastFilled.current, inputOf(form.current), ENTRY_FORM_FIELDS.entryDate)) {
      ask(
        () => (document.activeElement instanceof HTMLElement ? document.activeElement : null),
        t('discardChanges.replacedByTemplate'),
        apply,
      );
    } else {
      apply();
    }
  };
  useEffect(() => {
    if (registerFiller === undefined || !addingEntry) {
      return undefined;
    }
    return registerFiller(fillFrom);
  });
  const focusedBeforeSaving = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (state.outcome === 'rejected' && document.activeElement === document.body) {
      focusedBeforeSaving.current?.focus();
    }
  }, [state]);

  const submitSteps = useRef<SubmitSteps>(null);
  const submitted = useRef<FormData>(null);
  const send = (fields: FormData): void => {
    startTransition(() => {
      submitAction(fields);
    });
  };
  const addAgain = (): void => {
    const fields = new FormData();
    for (const [name, value] of submitted.current ?? []) {
      fields.append(name, value);
    }
    fields.set(ENTRY_FORM_FIELDS.confirmedRepeat, 'true');
    send(fields);
  };
  const submit = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const submitting = event.currentTarget;
    flushSync(() => submitSteps.current?.calculate());
    if (variant.browserChecks && !submitting.reportValidity()) {
      return;
    }
    const firstDay = submitting.querySelector<HTMLInputElement>(
      `[${TYPED_DIGITS_ATTRIBUTE}="${REPEAT_FORM_FIELDS.firstDay}"]`,
    );
    if (firstDay?.reportValidity() === false) {
      return;
    }
    flushSync(() => submitSteps.current?.fill?.());
    const fields = new FormData(submitting);
    submitted.current = fields;
    const focused = document.activeElement;
    focusedBeforeSaving.current =
      focused instanceof HTMLElement && submitting.contains(focused) ? focused : null;
    send(fields);
  };

  const chosenTitle =
    (choice: TitleChoice) =>
    (chosen: string): void => {
      setTypedTitle(chosen);
      setTemplateNotice(undefined);
      const offered = titleMatching(titles, chosen);
      if (offered !== undefined) {
        choice.onChoose(offered);
      }
    };

  const noLine = variant.template !== undefined && mode === 'multi-line' ? variant.template.leftOut : 0;
  const leftOutCount = templateNotice?.kind === 'left-out' ? templateNotice.count : 0;
  const noticeText =
    leftOutCount > 0
      ? t('entryTemplates.leftOut', { count: leftOutCount })
      : noLine > 0
        ? t('entryTemplates.lineHasNoAccount', { count: noLine })
        : '';
  const announcement = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const region = announcement.current;
    if (region === null) {
      return undefined;
    }
    region.textContent = '';
    if (noticeText === '') {
      return undefined;
    }
    const frame = requestAnimationFrame(() => {
      region.textContent = noticeText;
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [filling, noticeText]);

  const heading = (choice: TitleChoice): ReactNode => (
    <>
      {variant.labelledBy === undefined ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id={`${id}-title`} className={PANEL_TITLE}>
            {t('entryForm.title')}
          </h2>
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              aria-label={t('entryForm.reset')}
              disabled={busy || !resettable}
              onClick={reset}
              className={ICON_CONTROL}
            >
              <ResetIcon />
            </button>
            <FrequentEntriesButton />
          </div>
        </div>
      ) : null}

      <div className={variant.heading}>
        {variant.hasDay ? (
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
        ) : null}
        <div className="flex min-w-0 grow flex-col gap-1">
          <TitleCombobox
            id={`${id}-entry-title`}
            name={ENTRY_FORM_FIELDS.title}
            label={t('entryForm.entryTitle')}
            defaultValue={filled?.title ?? variant.entry?.title}
            titles={titles.map(({ title }) => title)}
            onChoose={chosenTitle(choice)}
            onType={(title) => {
              setTemplateNotice(undefined);
              setTypedTitle(title);
              choice.onType?.();
            }}
          />
          {templateNotice === undefined ? choice.notice : null}
          {templateNotice?.kind === 'needs-multi-line' ? (
            <NeedsMultiLineMark title={templateNotice.title} forTemplate />
          ) : null}
          <p
            id={variant.labelledBy === undefined ? undefined : `${variant.labelledBy}-notice`}
            className={`${typeClasses['body-dense']} text-warning empty:-mt-1`}
          >
            {noticeText}
          </p>
        </div>
        <div className={`${DENSE_FIELD} basis-full wide:col-span-full`}>
          <label htmlFor={`${id}-memo`} className={FIELD_LABEL}>{t('entryForm.memo')}</label>
          <input
            id={`${id}-memo`}
            name={ENTRY_FORM_FIELDS.memo}
            type="text"
            defaultValue={filled?.memo ?? variant.entry?.memo}
            disabled={busy}
            className={CONTROL}
          />
        </div>
        {templating === undefined ? null : <RepeatFields initial={templating.repeat} />}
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
      disabled={busy}
      onClick={onClick}
      className={`shrink-0 ${PRIMARY_BUTTON}`}
    >
      {busy ? variant.pending : variant.submit}
    </button>
  );

  return (
    <>
      {variant.adding ? <p ref={announcement} role="status" className="sr-only" /> : null}
      <form
        ref={form}
        aria-labelledby={variant.labelledBy ?? `${id}-title`}
        onSubmit={submit}
        noValidate
        className={`relative ${ENTRY_FORM_FRAME} ${variant.frame}`}
      >
        <HeldUntilHydrated>
          <input type="hidden" name={ENTRY_FORM_FIELDS.entryFormMode} value={mode} />

          <FormLock value={busy}>
            <Fragment key={`${String(resetKey)}-${String(filling?.count ?? 0)}`}>
              {children({
                id,
                filled,
                day,
                offeredDays: day ?? possibleDays,
                entry: variant.entry,
                hasDay: variant.hasDay,
                matchedTitle,
                heading,
                refusal,
                submitButton,
                submitSteps,
                amountsOptional: variant.amountsOptional,
                keptAccounts: (templating?.entry ?? variant.template)?.lines.map((line) => line.account) ?? NO_ACCOUNTS,
              })}
            </Fragment>
          </FormLock>
        </HeldUntilHydrated>
      </form>
      {variant.adding ? (
        <RepeatedEntryDialog
          answer={state}
          pending={pending}
          opener={() =>
            focusedBeforeSaving.current ??
            form.current?.querySelector<HTMLButtonElement>('button[type="submit"]') ??
            null
          }
          onAddAgain={addAgain}
        />
      ) : null}
    </>
  );
}
