'use client';

import { useTranslations } from 'next-intl';
import {
  accountsIn,
  entryFormModeSchema,
  sideSchema,
  type AccountId,
  type AccountOutput,
  type ChartOutput,
  type OfferedTitle,
  type PostedEntry,
  type Side,
} from '@repo/contracts';
import { typeClasses } from '@repo/ui/type-classes';
import { GuardedLink } from './guarded-link';
import { useState, type ReactNode } from 'react';
import { SETTINGS_PATH } from '../server/return-path';
import {
  AccountPicker,
  AccountRow,
  ChooseAccountButton,
  UnderAccountName,
  useAccountSheet,
  type AccountChoice,
} from './account-picker';
import {
  AmountInput,
  ENTRY_FORM_GRID,
  CHOSEN_ACCOUNT_ATTRIBUTE,
  EntryFormShell,
  type EntryFormParts,
  type EntryFormProps,
} from './entry-form';
import { linesOn } from './entry-lines';
import { WarningWithHelpTip } from './help-tip';
import { twoLineAmount, type StartingTemplate } from './entry-template-start';
import { isLine, linesOnDay, linesWithoutDay, offeredOn, type NamedLine } from './lines-on-day';
import { NotActiveMark, useNotActiveHold } from './not-active-on-day';
import { FORM_REFUSAL, LINK } from './text-classes';
import { suggestedOn } from './suggested-accounts';
import { prefillFrom, type PrefilledLine } from './title-prefill';
import { useCuedAccountName } from './type-band';

const NOTHING_CHOSEN: AccountChoice = { debit: undefined, credit: undefined };

const accountById = (chart: ChartOutput, id: AccountId | undefined): AccountOutput | undefined =>
  accountsIn(chart).find((account) => account.id === id);

const prefilledChoice = (chart: ChartOutput, lines: readonly PrefilledLine[]): AccountChoice => ({
  debit: accountById(chart, lines.find((line) => line.side === 'debit')?.account),
  credit: accountById(chart, lines.find((line) => line.side === 'credit')?.account),
});

type NeedsMultiLineMarkProps = {
  readonly title: string;
};

function NeedsMultiLineMark({ title }: NeedsMultiLineMarkProps): ReactNode {
  const t = useTranslations();
  return (
    <WarningWithHelpTip message={t('needsMultiLineMode.mark')}>
      {t.rich('needsMultiLineMode.explanation', {
        title,
        settings: (chunks) => (
          <GuardedLink href={SETTINGS_PATH} className={LINK}>
            {chunks}
          </GuardedLink>
        ),
      })}
    </WarningWithHelpTip>
  );
}

const accountOn = (
  chart: ChartOutput,
  entry: { readonly lines: readonly { readonly side: Side; readonly account: AccountId }[] },
  side: Side,
): AccountOutput | undefined => accountById(chart, linesOn(entry, side)[0]?.account);

const namedLines = (choice: AccountChoice): readonly NamedLine[] =>
  sideSchema.options.flatMap((side) => {
    const account = choice[side];
    return account === undefined
      ? []
      : [{ side, account: account.id, accountName: account.name }];
  });

const choiceOf = (
  chart: ChartOutput,
  entry: PostedEntry | undefined,
  template: StartingTemplate | undefined,
): AccountChoice => {
  const source = entry ?? template;
  return source === undefined
    ? NOTHING_CHOSEN
    : { debit: accountOn(chart, source, 'debit'), credit: accountOn(chart, source, 'credit') };
};

const startingAmount = (entry: PostedEntry | undefined, template: StartingTemplate | undefined): string =>
  entry === undefined ? (template === undefined ? '' : twoLineAmount(template.lines)) : String(entry.total);

type TwoLineFieldsProps = EntryFormParts & {
  readonly chart: ChartOutput;
};

function TwoLineFields({
  id,
  day,
  chart,
  entry,
  template,
  hasDay,
  matchedTitle,
  heading,
  refusal,
  submitButton,
  amountsOptional,
  keptAccounts,
}: TwoLineFieldsProps): ReactNode {
  const t = useTranslations();
  const [picked, setPicked] = useState<AccountChoice>(() => choiceOf(chart, entry, template));
  const [amount, setAmount] = useState(() => startingAmount(entry, template));
  const [needsMultiLine, setNeedsMultiLine] = useState<string>();
  const sheet = useAccountSheet();
  const cuedName = useCuedAccountName();
  const offered = offeredOn(chart, day, keptAccounts);
  const named = namedLines(picked);
  const lines = hasDay ? linesOnDay(offered, named) : linesWithoutDay(named);
  const hold = useNotActiveHold(day, lines);

  const choose = (side: Side, account: AccountOutput): void => {
    hold.clear();
    setPicked((current) => ({ ...current, [side]: account }));
  };

  const isChosen = (side: Side, account: AccountId): boolean => picked[side]?.id === account;

  const chooseTitle = ({ title, lines: source }: OfferedTitle): void => {
    const prefill = prefillFrom(
      { mode: 'two-line', debit: picked.debit?.id, credit: picked.credit?.id, amount },
      source,
      chart,
    );
    setNeedsMultiLine(prefill.outcome === 'needs-multi-line' ? title : undefined);
    if (prefill.outcome === 'filled') {
      hold.clear();
      setPicked(prefilledChoice(chart, prefill.lines));
      setAmount(prefill.lines[0]?.amount ?? '');
    }
  };

  return (
    <div className={ENTRY_FORM_GRID}>
      <div className="flex min-w-0 flex-col gap-3">
        {heading({
          onChoose: chooseTitle,
          onType: () => {
            setNeedsMultiLine(undefined);
          },
          notice:
            needsMultiLine === undefined ? null : <NeedsMultiLineMark title={needsMultiLine} />,
        })}
        <div className={`flex flex-col ${typeClasses['body-dense']}`}>
          {sideSchema.options.map((side) => {
            const line = named.find((each) => each.side === side);
            const chosen = picked[side];
            return (
              <div
                key={side}
                {...(chosen === undefined ? {} : { [CHOSEN_ACCOUNT_ATTRIBUTE]: `${side}:${chosen.id}` })}
                role={chosen === undefined ? undefined : 'group'}
                aria-label={
                  chosen === undefined
                    ? undefined
                    : t('entryLine.name', {
                        side: t(`sides.${side}`),
                        account: cuedName(chosen.name, chosen.accountType, side),
                      })
                }
              >
                {offered.ids.size === 0 ? null : (
                  <ChooseAccountButton side={side} account={picked[side]} sheet={sheet} />
                )}
                <AccountRow side={side} account={picked[side]} />
                {line !== undefined && lines.notActive.some(isLine(line.side, line.account)) ? (
                  <UnderAccountName>
                    <NotActiveMark accountName={line.accountName} lineRemovable={false} />
                  </UnderAccountName>
                ) : null}
              </div>
            );
          })}
        </div>
        <div className="flex items-end gap-3">
          <div className="min-w-0 grow">
            <AmountInput
              id={`${id}-amount`}
              label={t('twoLineForm.amount')}
              value={amount}
              optional={amountsOptional}
              onAmountChange={setAmount}
            />
          </div>
          {submitButton(hold.holdSubmit)}
        </div>
        {hold.refused === undefined ? (
          refusal
        ) : (
          <p role="alert" className={FORM_REFUSAL}>
            {t(entry === undefined ? 'notActiveOnDay.twoLine.notAdded' : 'notActiveOnDay.twoLine.notSaved', {
              account: hold.refused.accountName,
            })}
          </p>
        )}
      </div>
      <AccountPicker
        id={id}
        chart={offered.chart}
        isChosen={isChosen}
        onPick={choose}
        suggested={suggestedOn(matchedTitle, offered)}
        sheet={sheet}
      />
    </div>
  );
}

export function TwoLineEntryForm({ action, chart, titles, editing, templating }: EntryFormProps): ReactNode {
  return (
    <EntryFormShell
      action={action}
      titles={titles}
      editing={editing}
      templating={templating}
      mode={entryFormModeSchema.enum['two-line']}
    >
      {(parts) => <TwoLineFields {...parts} chart={chart} />}
    </EntryFormShell>
  );
}
