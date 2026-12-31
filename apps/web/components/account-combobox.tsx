'use client';

import { useTranslations } from 'next-intl';
import { type AccountOutput } from '@repo/contracts';
import { CloseIcon } from '@repo/ui';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { anchorNameOf, setAnchor } from './anchor';
import { nameContains } from './chart-tree';
import { Combobox } from './combobox';
import { BARE_ICON_BUTTON, CONTROL, FIELD } from './control-classes';
import { settleAccount } from './settle-account';
import { TypeTile } from './type-band';

export type AccountComboboxProps = {
  readonly id: string;
  readonly name?: string;
  readonly label: string;
  readonly accounts: readonly AccountOutput[];
  readonly defaultValue: string | undefined;
  readonly placeholder: string;
  readonly notChosen: string;
  readonly escapeLeaves?: boolean;
  readonly listAbove?: boolean;
  readonly onSettle?: (account: AccountOutput | undefined) => void;
};

const keyOf = (account: AccountOutput): string => account.id;

export function AccountCombobox({
  id,
  name,
  label,
  accounts,
  defaultValue,
  placeholder,
  notChosen,
  escapeLeaves = false,
  listAbove = false,
  onSettle,
}: AccountComboboxProps): ReactNode {
  const t = useTranslations('entrySearch');
  const tTypes = useTranslations('accountTypes');
  const [chosen, setChosen] = useState(() => accounts.find((account) => account.id === defaultValue));
  const [text, setText] = useState(chosen?.name ?? '');
  const input = useRef<HTMLInputElement>(null);
  const labelId = `${id}-label`;
  const anchorName = listAbove ? anchorNameOf(id) : undefined;
  const anchor = useCallback(
    (element: HTMLDivElement | null): void => {
      if (anchorName !== undefined) setAnchor(element, anchorName);
    },
    [anchorName],
  );
  const showsChosen = chosen !== undefined && text === chosen.name;
  const settled = settleAccount(text, accounts);
  const refusal = settled.outcome === 'refused' ? notChosen : '';
  const restored = text === (chosen?.name ?? '');

  const report = (typed: string): void => {
    const reported = settleAccount(typed, accounts);
    onSettle?.(reported.outcome === 'account' ? reported.account : undefined);
  };

  const type = (typed: string): void => {
    setText(typed);
    report(typed);
  };

  const choose = (account: AccountOutput | undefined): void => {
    setChosen(account);
    setText(account?.name ?? '');
    onSettle?.(account);
  };

  const settle = (): void => {
    if (settled.outcome !== 'refused') {
      choose(settled.outcome === 'account' ? settled.account : undefined);
    }
  };

  useEffect(() => {
    input.current?.setCustomValidity(refusal);
  }, [refusal]);

  useEffect(() => {
    const form = input.current?.form;
    form?.addEventListener('submit', settle);
    return () => {
      form?.removeEventListener('submit', settle);
    };
  });

  return (
    <div className={`${FIELD} max-w-full min-w-0`}>
      <label id={labelId} htmlFor={id}>
        {label}
      </label>
      <div ref={anchor} className="relative">
        {showsChosen ? (
          <span className="pointer-events-none absolute inset-y-0 left-2 flex items-center">
            <TypeTile accountType={chosen.accountType} />
          </span>
        ) : null}
        <Combobox
          id={id}
          labelId={labelId}
          {...(anchorName === undefined ? {} : { listAbove: anchorName })}
          value={text}
          offered={accounts.filter(nameContains(text))}
          keyOf={keyOf}
          optionLabel={(account) =>
            t('accountOption', { name: account.name, type: tTypes(account.accountType) })
          }
          renderOption={(account) => (
            <span className="flex items-start gap-2">
              <span className="flex h-lh shrink-0 items-center">
                <TypeTile accountType={account.accountType} />
              </span>
              <span className="min-w-0">{account.name}</span>
            </span>
          )}
          placeholder={placeholder}
          emptyMessage={t('noAccountMatches')}
          className={`w-0 min-w-full ${showsChosen ? 'pl-8' : ''} ${chosen === undefined ? '' : 'pr-9'}`}
          onType={type}
          onChoose={choose}
          inputRef={input}
          onOpen={(field) => {
            if (showsChosen) {
              field.select();
            }
          }}
          {...(escapeLeaves && restored
            ? {}
            : {
                onEscapeClosed: () => {
                  choose(chosen);
                },
              })}
          onLeave={settle}
        />
        {chosen === undefined ? null : (
          <button
            type="button"
            aria-label={t('clearAccount')}
            onClick={() => {
              choose(undefined);
              input.current?.focus();
            }}
            className={`absolute inset-y-0 right-0 w-9 ${BARE_ICON_BUTTON}`}
          >
            <CloseIcon />
          </button>
        )}
        <ClosedSelectWidth choices={[placeholder, ...accounts.map((account) => account.name)]} />
      </div>
      {name === undefined ? null : (
        <input type="hidden" name={name} value={settled.outcome === 'account' ? settled.account.id : ''} />
      )}
    </div>
  );
}

function ClosedSelectWidth({ choices }: { readonly choices: readonly string[] }): ReactNode {
  return (
    <div aria-hidden className="h-0 overflow-hidden">
      <select tabIndex={-1} className={`${CONTROL} block max-w-full`}>
        {choices.map((choice, index) => (
          <option key={index}>{choice}</option>
        ))}
      </select>
    </div>
  );
}
