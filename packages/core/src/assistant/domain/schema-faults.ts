type SchemaIssue = {
  readonly code?: string | undefined;
  readonly path: readonly PropertyKey[];
  readonly message: string;
  readonly errors?: readonly (readonly SchemaIssue[])[] | undefined;
};

const closestOf = (branches: readonly (readonly SchemaIssue[])[]): readonly SchemaIssue[] | undefined =>
  branches.find((issues) => issues.every(({ code }) => code !== 'unrecognized_keys')) ?? branches[0];

function faultsAt(at: readonly PropertyKey[], { path, message, errors }: SchemaIssue): readonly string[] {
  const here = [...at, ...path];
  const branch = closestOf(errors ?? []);
  return branch === undefined
    ? [`${here.map(String).join('.')}: ${message}`]
    : branch.flatMap((issue) => faultsAt(here, issue));
}

export const schemaFaults = (issues: readonly SchemaIssue[]): string =>
  issues.flatMap((issue) => faultsAt([], issue)).join('; ');
