export const parsePositiveInteger = (value: string): number | undefined =>
  /^[1-9]\d*$/.test(value) ? Number(value) : undefined;

export const positiveIntegerFromEnv = (
  env: NodeJS.ProcessEnv,
  name: string,
): number | undefined => {
  const value = env[name];
  if (value === undefined || value === '') return undefined;
  const parsed = parsePositiveInteger(value);
  if (parsed === undefined) {
    throw new Error(`${name} must be a positive whole number, got "${value}".`);
  }
  return parsed;
};
