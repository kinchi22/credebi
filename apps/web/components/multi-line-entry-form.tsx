'use client';

import { useTranslations } from 'next-intl';
import {
  ENTRY_FORM_FIELDS,
  entryFormModeSchema,
  type AccountId,
  type AccountOutput,
  type AccountType,
  type ChartOutput,
  type DomainError,
  type Money,
  type OfferedTitle,
  type PostedEntry,
  type Result,
  type Side,
} from '@repo/contracts';
import {
  differenceFill,
  draftTotals,
  type DifferenceFill,
  type DraftLine,
  type DraftTotals,
} from '@repo/core/entries';
import { isZeroMoney, moneyToMinorUnits } from '@repo/core/money';
import { CloseIcon } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import { useImperativeHandle, useState, type ReactNode } from 'react';
import { AccountPicker, AddAccountButton, useAccountSheet } from './account-picker';
import { formatAmount } from './amount';
import { BARE_ICON_BUTTON, BUTTON } from './control-classes';
import { AmountInput } from './amount-input';
import { calculatedText } from './calculated-amount';
import {
  ENTRY_FORM_GRID,
  EntryFormShell,
  type EntryFormParts,
  type EntryFormProps,
} from './entry-form';
import { isLine, linesOnDay, linesWithoutDay, offeredOn } from './lines-on-day';
import { NotActiveMark, useNotActiveHold } from './not-active-on-day';
import { accountTypesIn, SIDES } from './entry-lines';
import { SIDE_TONE } from './side-classes';
import { DANGER_TEXT, FORM_REFUSAL } from './text-classes';
import { useFormLocked } from './use-form-lock';
import { suggestedOn } from './suggested-accounts';
import { prefillFrom } from './title-prefill';
import { CuedAccount, useCuedAccountName } from './type-band';

type ChosenLine = DraftLine & {
  readonly account: AccountId;
  readonly accountName: string;
};

const linesOf = (entry: PostedEntry | undefined): readonly ChosenLine[] =>
  (entry?.lines ?? []).map((line) => ({
    side: line.side,
    account: line.account,
    accountName: line.accountName,
    amount: String(line.amount),
  }));

const LINE_GRID = 'grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-3';
const AMOUNT_COLUMN = 'flex min-w-0 gap-1';
const REMOVE_COLUMN = 'w-8 shrink-0 wide:w-6';

type SideTotalProps = {
  readonly side: Side;
  readonly amount: Money;
  readonly ruled: boolean;
};

const SIDE_TOTAL_TEST_ID: Readonly<Record<Side, string>> = {
  debit: 'debit-total',
  credit: 'credit-total',
};

function SideTotal({ side, amount, ruled }: SideTotalProps): ReactNode {
  const t = useTranslations();
  return (
    <p
      className={`${LINE_GRID} items-baseline border-t border-dashed border-border pt-1.5 pb-1 ${ruled ? '' : 'wide:border-t-0'} ${typeClasses['body-dense']}`}
    >
      <span className="text-text-muted">{t(`multiLineForm.${side}Total`)}</span>
      <span className={AMOUNT_COLUMN}>
        <span
          data-testid={SIDE_TOTAL_TEST_ID[side]}
          className={`min-w-0 grow border border-transparent px-2 text-right ${typeClasses.figure}`}
        >
          {formatAmount(amount)}
        </span>
        <span aria-hidden="true" className={REMOVE_COLUMN} />
      </span>
    </p>
  );
}

type DifferenceRowProps = {
  readonly totals: Result<DraftTotals, DomainError>;
  readonly fill: (() => void) | undefined;
  readonly refusal: ReactNode;
  readonly submitButton: ReactNode;
};

function DifferenceRow({ totals, fill, refusal, submitButton }: DifferenceRowProps): ReactNode {
  const t = useTranslations();
  const locked = useFormLocked();
  return (
    <div className="flex flex-col gap-2 border-t-3 border-double border-text pt-2.5">
      <div className="flex items-center gap-3">
        <div className="flex min-w-0 grow items-center gap-2.5">
          {totals.ok ? (
            <p className="flex min-w-0 items-baseline gap-2.5">
              <span className={`${typeClasses.label} text-text-muted`}>
                {t('multiLineForm.difference')}
              </span>
              <span
                data-testid="difference"
                className={`${typeClasses.figure} ${isZeroMoney(totals.value.difference) ? 'text-text' : 'font-medium text-warning'}`}
              >
                {formatAmount(totals.value.difference)}
              </span>
            </p>
          ) : (
            <p className={`min-w-0 ${DANGER_TEXT} ${typeClasses['body-dense']}`}>
              {t('multiLineForm.tooLarge')}
            </p>
          )}
          <button
            type="button"
            aria-disabled={fill === undefined}
            disabled={locked}
            onClick={fill}
            className={`shrink-0 ${BUTTON}`}
          >
            {t('multiLineForm.fillDifference')}
          </button>
        </div>
        {submitButton}
      </div>
      {refusal}
    </div>
  );
}

const amountFieldId = (id: string, line: ChosenLine): string =>
  `${id}-${line.side}-${line.account}-amount`;

type LineFieldsProps = {
  readonly id: string;
  readonly line: ChosenLine;
  readonly accountType: AccountType | undefined;
  readonly active: boolean;
  readonly amountOptional: boolean;
  readonly amountFillable: boolean;
  readonly onAmountChange: (amount: string) => void;
  readonly onRemove: () => void;
};

function LineFields({
  id,
  line,
  accountType,
  active,
  amountOptional,
  amountFillable,
  onAmountChange,
  onRemove,
}: LineFieldsProps): ReactNode {
  const t = useTranslations();
  const locked = useFormLocked();
  const cuedName = useCuedAccountName();
  const amountId = amountFieldId(id, line);

  return (
    <fieldset
      aria-label={t('entryLine.name', {
        side: t(`sides.${line.side}`),
        account:
          accountType === undefined
            ? line.accountName
            : cuedName(line.accountName, accountType, line.side),
      })}
      className={`${LINE_GRID} items-center py-1 ${typeClasses['body-dense']}`}
    >
      <input type="hidden" name={ENTRY_FORM_FIELDS.account} value={line.account} />
      <input type="hidden" name={ENTRY_FORM_FIELDS.side} value={line.side} />
      <div className="flex min-w-0 flex-col">
        <p aria-hidden className="font-semibold wrap-anywhere">
          {accountType === undefined ? (
            line.accountName
          ) : (
            <CuedAccount accountType={accountType} side={line.side}>
              <span className="min-w-0">{line.accountName}</span>
            </CuedAccount>
          )}
        </p>
        {active ? null : (
          <NotActiveMark accountName={line.accountName} lineRemovable />
        )}
      </div>
      <div className={`${AMOUNT_COLUMN} items-center`}>
        <div className="min-w-0 grow">
          <AmountInput
            id={amountId}
            label={t('multiLineForm.amount')}
            value={line.amount}
            optional={amountOptional}
            fillable={amountFillable}
            onAmountChange={onAmountChange}
          />
        </div>
        <button
          type="button"
          aria-label={t('multiLineForm.remove')}
          onClick={onRemove}
          disabled={locked}
          className={`${REMOVE_COLUMN} h-control ${BARE_ICON_BUTTON} disabled:opacity-50`}
        >
          <CloseIcon />
        </button>
      </div>
    </fieldset>
  );
}

type NotActiveRefusalProps = {
  readonly editing: boolean;
  readonly line: ChosenLine;
};

function NotActiveRefusal({ editing, line }: NotActiveRefusalProps): ReactNode {
  const t = useTranslations();
  return (
    <p role="alert" className={FORM_REFUSAL}>
      {t(editing ? 'notActiveOnDay.multiLine.notSaved' : 'notActiveOnDay.multiLine.notAdded', {
        side: t(`sides.${line.side}`),
        account: line.accountName,
      })}
    </p>
  );
}

type MultiLineFieldsProps = EntryFormParts & {
  readonly chart: ChartOutput;
};

function MultiLineFields({
  id,
  filled,
  day,
  chart,
  entry,
  hasDay,
  matchedTitle,
  heading,
  refusal,
  submitButton,
  submitSteps,
  amountsOptional,
  keptAccounts,
}: MultiLineFieldsProps): ReactNode {
  const t = useTranslations();
  const [picked, setPicked] = useState<readonly ChosenLine[]>(() =>
    filled === undefined ? linesOf(entry) : filled.lines,
  );
  const sheet = useAccountSheet();
  const accountTypes = accountTypesIn(chart);
  const offered = offeredOn(chart, day, keptAccounts);
  const lines = hasDay ? linesOnDay(offered, picked) : linesWithoutDay(picked);
  const hold = useNotActiveHold(day, lines);

  const remove = (side: Side, account: AccountId): void => {
    hold.clear();
    setPicked((current) => current.filter((line) => !isLine(side, account)(line)));
  };

  const pick = (side: Side, account: AccountOutput, ticked: boolean): void => {
    if (!ticked) {
      remove(side, account.id);
      return;
    }
    setPicked((current) => [
      ...current,
      { side, account: account.id, accountName: account.name, amount: '' },
    ]);
  };

  const changeAmount = (side: Side, account: AccountId, amount: string): void => {
    setPicked((current) =>
      current.map((line) => (isLine(side, account)(line) ? { ...line, amount } : line)),
    );
  };

  const isChosen = (side: Side, account: AccountId): boolean =>
    picked.some(isLine(side, account));

  const chooseTitle = ({ lines: source }: OfferedTitle): void => {
    const prefill = prefillFrom({ mode: 'multi-line', lines: picked }, source, chart);
    if (prefill.outcome === 'filled') {
      hold.clear();
      setPicked(prefill.lines);
    }
  };

  const totals = draftTotals(lines.counted);
  const fillFrom = ({ line, amount }: DifferenceFill<ChosenLine>) => (): void => {
    changeAmount(line.side, line.account, String(moneyToMinorUnits(amount)));
  };
  const fill = differenceFill(lines.counted);
  const fillOnSubmit = amountsOptional ? undefined : fill;
  useImperativeHandle(submitSteps, () => ({
    calculate: () => {
      setPicked((current) => current.map((line) => ({ ...line, amount: calculatedText(line.amount) })));
    },
    ...(fillOnSubmit === undefined ? {} : { fill: fillFrom(fillOnSubmit) }),
  }));
  const isActive = (line: ChosenLine): boolean => !lines.notActive.includes(line);

  return (
    <div className={ENTRY_FORM_GRID}>
      <div className="flex min-w-0 flex-col gap-3">
        {heading({ onChoose: chooseTitle })}
        <div className="flex flex-col">
          {SIDES.map((side) => {
            const sideLines = picked.filter((line) => line.side === side);
            return (
              <div key={side} className={`flex flex-col border-t-2 pt-2 ${SIDE_TONE[side].edge}`}>
                <p aria-hidden className={`${typeClasses.label} pb-1 ${SIDE_TONE[side].text}`}>
                  {t(`sides.${side}`)}
                </p>
                <div className="flex flex-col">
                  {sideLines.map((line) => (
                    <LineFields
                      key={`${line.side}-${line.account}`}
                      id={id}
                      line={line}
                      accountType={accountTypes.get(line.account)}
                      active={isActive(line)}
                      amountOptional={amountsOptional}
                      amountFillable={line === fillOnSubmit?.line}
                      onAmountChange={(amount) => {
                        changeAmount(line.side, line.account, amount);
                      }}
                      onRemove={() => {
                        remove(line.side, line.account);
                      }}
                    />
                  ))}
                </div>
                {offered.ids.size === 0 ? null : <AddAccountButton side={side} sheet={sheet} />}
                {totals.ok ? (
                  <SideTotal side={side} amount={totals.value[side]} ruled={sideLines.length > 0} />
                ) : null}
              </div>
            );
          })}
        </div>
        <DifferenceRow
          totals={totals}
          fill={fill === undefined ? undefined : fillFrom(fill)}
          refusal={
            hold.refused === undefined ? (
              refusal
            ) : (
              <NotActiveRefusal editing={entry !== undefined} line={hold.refused} />
            )
          }
          submitButton={submitButton(hold.holdSubmit)}
        />
      </div>
      <AccountPicker
        id={id}
        chart={offered.chart}
        multiple
        isChosen={isChosen}
        onPick={pick}
        suggested={suggestedOn(matchedTitle, offered)}
        sheet={sheet}
      />
    </div>
  );
}

export function MultiLineEntryForm({ action, chart, titles, editing, templating }: EntryFormProps): ReactNode {
  return (
    <EntryFormShell
      action={action}
      chart={chart}
      titles={titles}
      editing={editing}
      templating={templating}
      mode={entryFormModeSchema.enum['multi-line']}
    >
      {(parts) => <MultiLineFields {...parts} chart={chart} />}
    </EntryFormShell>
  );
}
