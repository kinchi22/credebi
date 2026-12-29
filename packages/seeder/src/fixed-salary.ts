import { type StartingNodes } from '@repo/core/accounts';

export function withFixedSalary(nodes: StartingNodes): StartingNodes {
  const salary = { ...nodes.accounts.salary, fixed: true };
  return {
    ...nodes,
    chart: {
      ...nodes.chart,
      accounts: nodes.chart.accounts.map((account) => (account.id === salary.id ? salary : account)),
    },
    accounts: { ...nodes.accounts, salary },
  };
}
