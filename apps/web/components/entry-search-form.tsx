'use client';

import Form from 'next/form';
import { useTranslations } from 'next-intl';
import {
  SEARCH_CRITERIA_FIELDS,
  accountsIn,
  type ChartOutput,
  type SearchCriteriaInput,
  type OfferedTitle,
} from '@repo/contracts';
import { endedLast } from '@repo/core/accounts';
import { PANEL } from '@repo/ui';
import { useId, type ReactNode } from 'react';
import { ENTRY_SEARCH_PATH } from '../server/return-path';
import { useBrowserToday } from './use-browser-today';
import { CONTROL, FIELD } from './control-classes';
import { HeldUntilHydrated } from './held-until-hydrated';
import { PendingSubmitButton } from './pending-submit-button';
import { RangeFields } from './range-fields';
import { AccountCombobox } from './account-combobox';
import { TitleCombobox } from './title-combobox';

const TEXT_FIELD = 'grow wide:min-w-0 wide:basis-0';
const TEXT_CONTROL = 'wide:w-0 wide:min-w-full';
const TEXT_GROUP = 'contents wide:flex wide:min-w-80 wide:grow wide:items-end wide:gap-3';

export type EntrySearchFormProps = {
  readonly criteria: SearchCriteriaInput;
  readonly chart: ChartOutput;
  readonly titles: readonly OfferedTitle[];
};

export function EntrySearchForm({ criteria, chart, titles }: EntrySearchFormProps): ReactNode {
  const t = useTranslations();
  const id = useId();
  const today = useBrowserToday();
  const accounts = today === undefined ? accountsIn(chart) : endedLast(accountsIn(chart), today);

  return (
    <Form
      aria-labelledby={`${id}-title`}
      action={ENTRY_SEARCH_PATH}
      prefetch={false}
      className={`relative flex flex-wrap items-end gap-3 ${PANEL}`}
    >
      <HeldUntilHydrated>
        <RangeFields
          heading={{ id: `${id}-title`, text: t('entrySearch.title') }}
          granularity="day"
          names={SEARCH_CRITERIA_FIELDS}
          from={criteria.from}
          to={criteria.to}
          today={today}
          emptyEndsAllowed
        >
          <AccountCombobox
            placeholder={t('entrySearch.anyAccount')}
            notChosen={t('entrySearch.accountNotChosen')}
            id={`${id}-account`}
            name={SEARCH_CRITERIA_FIELDS.account}
            label={t('entrySearch.account')}
            accounts={accounts}
            defaultValue={criteria.account}
          />

          <div className={TEXT_GROUP}>
            <TitleCombobox
              id={`${id}-title-criterion`}
              name={SEARCH_CRITERIA_FIELDS.title}
              label={t('entrySearch.entryTitle')}
              defaultValue={criteria.title}
              titles={titles.map(({ title }) => title)}
              dense={false}
              className={TEXT_FIELD}
              inputClassName={TEXT_CONTROL}
            />

            <div className={`${FIELD} ${TEXT_FIELD}`}>
              <label htmlFor={`${id}-memo`}>{t('entrySearch.memo')}</label>
              <input
                id={`${id}-memo`}
                name={SEARCH_CRITERIA_FIELDS.memo}
                type="text"
                defaultValue={criteria.memo ?? ''}
                className={`${CONTROL} ${TEXT_CONTROL}`}
              />
            </div>

            <PendingSubmitButton label={t('entrySearch.submit')} pendingLabel={t('entrySearch.submitPending')} />
          </div>
        </RangeFields>
      </HeldUntilHydrated>
    </Form>
  );
}
