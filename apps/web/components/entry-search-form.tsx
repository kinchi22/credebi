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
import { PANEL, PANEL_TITLE } from '@repo/ui';
import { useId, type ReactNode } from 'react';
import { ENTRY_SEARCH_PATH } from '../server/return-path';
import { useBrowserToday } from './use-browser-today';
import { CONTROL, FIELD, SEARCH_FORM_LAYOUT, SEARCH_TEXT_FIELD, SEARCH_TEXT_GROUP } from './control-classes';
import { HeldUntilHydrated } from './held-until-hydrated';
import { PendingSubmitButton } from './pending-submit-button';
import { RangeFields } from './range-fields';
import { AccountCombobox } from './account-combobox';
import { TitleCombobox } from './title-combobox';

const TEXT_CONTROL = 'wide:w-0 wide:min-w-full';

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
      className={`relative ${SEARCH_FORM_LAYOUT} ${PANEL}`}
    >
      <HeldUntilHydrated>
        <h2
          id={`${id}-title`}
          className={`w-full ${PANEL_TITLE}`}
        >
          {t('entrySearch.title')}
        </h2>

        <RangeFields granularity="day" names={SEARCH_CRITERIA_FIELDS} from={criteria.from} to={criteria.to} today={today}>
          <AccountCombobox
            id={`${id}-account`}
            name={SEARCH_CRITERIA_FIELDS.account}
            label={t('entrySearch.account')}
            accounts={accounts}
            defaultValue={criteria.account}
          />

          <div className={SEARCH_TEXT_GROUP}>
            <TitleCombobox
              id={`${id}-title-criterion`}
              name={SEARCH_CRITERIA_FIELDS.title}
              label={t('entrySearch.entryTitle')}
              defaultValue={criteria.title}
              titles={titles.map(({ title }) => title)}
              dense={false}
              className={SEARCH_TEXT_FIELD}
              inputClassName={TEXT_CONTROL}
            />

            <div className={`${FIELD} ${SEARCH_TEXT_FIELD}`}>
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
