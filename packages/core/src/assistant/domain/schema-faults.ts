type SchemaIssue = { readonly path: readonly PropertyKey[]; readonly message: string };

export const schemaFaults = (issues: readonly SchemaIssue[]): string =>
  issues.map(({ path, message }) => `${path.map(String).join('.')}: ${message}`).join('; ');
