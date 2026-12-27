import { createHash } from 'node:crypto';
import { domainError, err, ok, type DomainError, type Result } from '@repo/contracts';
import { startingChart } from '@repo/core/accounts';
import { type LogicalBooks } from './books';
import { createLogicalIds } from './logical-ids';
import { type RunParameters, type ScenarioName } from './scenario';
import { startingChartCopy } from './starting-copy';
import { generateEdge } from './edge';
import { EDGE_PARTS, type EdgePart } from './edge-catalog';
import { generateDense } from './dense';
import { generateTypical } from './typical';
import { COMPLEX_VOLUME } from './volume';

const GENERATORS: Readonly<
  Record<
    Exclude<ScenarioName, 'edge'>,
    (parameters: RunParameters) => Result<LogicalBooks, DomainError>
  >
> = {
  empty: ({ referenceDate, language }) =>
    ok({
      startsOn: referenceDate,
      starting: startingChart(referenceDate, startingChartCopy(language), createLogicalIds()),
      added: { accounts: [], groups: [] },
      entries: [],
      templates: [],
      budgets: [],
    }),
  typical: generateTypical,
  complex: (parameters) => generateDense({ ...parameters, volume: COMPLEX_VOLUME, templates: true, budgets: true }),
  large: (parameters) =>
    parameters.volume === undefined
      ? err(domainError('INVALID_INPUT', 'The Large Scenario needs its months, Accounts and Entries.'))
      : generateDense({ ...parameters, volume: parameters.volume }),
};

export const seedUserParts = (scenario: ScenarioName): readonly (EdgePart | undefined)[] =>
  scenario === 'edge' ? [undefined, ...EDGE_PARTS] : [undefined];

export function generateBooks(
  parameters: RunParameters,
  part?: EdgePart,
): Result<LogicalBooks, DomainError> {
  if (parameters.scenario === 'edge') {
    const generated = generateEdge(parameters);
    if (!generated.ok) {
      return generated;
    }
    const found = generated.value.parts.find((each) => each.part === part);
    return found === undefined
      ? err(domainError('INVALID_INPUT', `The Edge Cases books hold no Seed User named ${String(part)}.`))
      : ok(found.books);
  }
  if (part !== undefined) {
    return err(domainError('INVALID_INPUT', `The ${parameters.scenario} Scenario has one Seed User, not ${part}.`));
  }
  return GENERATORS[parameters.scenario](parameters);
}

export function digestOf(books: LogicalBooks): string {
  const { templates, budgets, ...rest } = books;
  return createHash('sha256')
    .update(
      JSON.stringify({
        ...rest,
        ...(templates.length === 0
          ? {}
          : { templates: templates.map(({ repeat, ...template }) => (repeat === null ? template : { ...template, repeat })) }),
        ...(budgets.length === 0 ? {} : { budgets }),
      }),
    )
    .digest('hex');
}

export function digestOfScenario(parameters: RunParameters): Result<string, DomainError> {
  const digests: string[] = [];
  for (const part of seedUserParts(parameters.scenario)) {
    const books = generateBooks(parameters, part);
    if (!books.ok) {
      return books;
    }
    digests.push(digestOf(books.value));
  }
  return ok(digests.length === 1 ? digests.join('') : createHash('sha256').update(digests.join('\n')).digest('hex'));
}
