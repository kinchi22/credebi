import { useTranslations } from 'next-intl';
import { type AccountId, type IncomeStatementOutput, type IncomeStatementQuery, type Money } from '@repo/contracts';
import { type ReactNode } from 'react';
import { type IncomeStatementAnswer } from '../server/income-statement';
import { type Shown } from '../server/report-outcome';
import { accountSearchPath } from '../server/return-path';
import { FixedIconAfterName } from './fixed-mark';
import { type KeepCollapsed } from './statement-group';
import { type SectionPart, StatementTables } from './statement-tables';
import { DANGER_TEXT } from './text-classes';

export type IncomeStatementTablesProps = {
  readonly statement: IncomeStatementOutput;
  readonly period: IncomeStatementQuery;
  readonly keep: KeepCollapsed;
};

export function IncomeStatementTables({ statement, period, keep }: IncomeStatementTablesProps): ReactNode {
  const t = useTranslations('incomeStatement');
  const hrefOf = (account: AccountId): string => accountSearchPath(account, period);
  const partsOf = (
    { fixed, variable }: { readonly fixed: Money; readonly variable: Money },
    fixedLabel: string,
    variableLabel: string,
  ): readonly SectionPart[] => [
    { key: 'fixed', label: fixedLabel, mark: <FixedIconAfterName />, amount: fixed },
    { key: 'variable', label: variableLabel, amount: variable },
  ];

  return (
    <StatementTables
      left={{ accountType: 'expense', totalLabel: t('totalExpense'), shareLabel: t('shareOfTotalExpense'), section: statement.expense, parts: partsOf(statement.expense, t('fixedExpense'), t('variableExpense')), hrefOf }}
      right={{ accountType: 'revenue', totalLabel: t('totalRevenue'), shareLabel: t('shareOfTotalRevenue'), section: statement.revenue, parts: partsOf(statement.revenue, t('fixedRevenue'), t('variableRevenue')), hrefOf }}
      totals={{
        caption: t('totals'),
        rows: [
          { label: t('totalRevenue'), amount: statement.revenue.total, kind: 'revenue' },
          { label: t('totalExpense'), amount: statement.expense.total, kind: 'expense' },
        ],
        result: { label: t('netIncome'), amount: statement.netIncome },
      }}
      keep={keep}
    />
  );
}

export type IncomeStatementOutcomeProps = {
  readonly answer: Shown<IncomeStatementAnswer>;
  readonly keep: KeepCollapsed;
};

export function IncomeStatementOutcome({ answer, keep }: IncomeStatementOutcomeProps): ReactNode {
  const t = useTranslations('incomeStatement');
  if (answer.outcome === 'answered') {
    return <IncomeStatementTables statement={answer.statement} period={answer.period} keep={keep} />;
  }
  return (
    <p role="alert" className={DANGER_TEXT}>
      {t(answer.outcome === 'tooLarge' ? 'tooLarge' : 'refused')}
    </p>
  );
}
