export const positiveIntegerFromEnv = (
  env: NodeJS.ProcessEnv,
  name: string,
): number | undefined => {
  const value = env[name];
  if (value === undefined || value === '') return undefined;
  if (!/^[1-9]\d*$/.test(value)) {
    throw new Error(`${name} must be a positive whole number, got "${value}".`);
  }
  return Number(value);
};
