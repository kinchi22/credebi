export function nothingTyped(typed: readonly string[]): boolean {
  return typed.every((text) => text === '');
}
