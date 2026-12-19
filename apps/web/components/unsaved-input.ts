export const TYPED_DIGITS_ATTRIBUTE = 'data-typed-digits';

export const unsavedInput = (fields: FormData, typedDigits: readonly string[]): string =>
  JSON.stringify([[...fields], typedDigits]);

export function inputOf(form: HTMLFormElement | null): string {
  if (form === null) {
    return '';
  }
  const typed = [...form.querySelectorAll<HTMLInputElement>(`[${TYPED_DIGITS_ATTRIBUTE}]`)].map(
    (field) => field.value,
  );
  return unsavedInput(new FormData(form), typed);
}
