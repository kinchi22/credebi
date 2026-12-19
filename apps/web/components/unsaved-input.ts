export const unsavedInput = (fields: FormData, typedDigits: readonly string[]): string =>
  JSON.stringify([[...fields], typedDigits]);
