import { createHash } from 'node:crypto';
import { ok, type DomainError, type Result } from '@repo/contracts';
import { startingChart } from '@repo/core/accounts';
import { type LogicalBooks } from './books';
import { createLogicalIds } from './logical-ids';
import { type RunParameters, type ScenarioName } from './scenario';
import { startingChartCopy } from './starting-copy';
import { generateTypical } from './typical';

const GENERATORS: Readonly<
  Record<ScenarioName, (parameters: RunParameters) => Result<LogicalBooks, DomainError>>
> = {
  empty: ({ referenceDate, language }) =>
    ok({
      startsOn: referenceDate,
      starting: startingChart(referenceDate, startingChartCopy(language), createLogicalIds()),
      added: { accounts: [], groups: [] },
      entries: [],
    }),
  typical: generateTypical,
};

export const generateBooks = (parameters: RunParameters): Result<LogicalBooks, DomainError> =>
  GENERATORS[parameters.scenario](parameters);

export const digestOf = (books: LogicalBooks): string =>
  createHash('sha256').update(JSON.stringify(books)).digest('hex');
