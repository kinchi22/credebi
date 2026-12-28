export const titleKey = (title: string): string => title.trim().toLowerCase();

export function titleMatching<Titled extends { readonly title: string }>(
  titles: readonly Titled[],
  typed: string,
): Titled | undefined {
  const key = titleKey(typed);
  return key === '' ? undefined : titles.find(({ title }) => titleKey(title) === key);
}

export function latestDayByTitle(
  titled: readonly { readonly title: string; readonly day: string }[],
): (title: string) => string | null {
  const days = new Map<string, string>();
  for (const { title, day } of titled) {
    const key = titleKey(title);
    const held = days.get(key);
    if (held === undefined || day > held) {
      days.set(key, day);
    }
  }
  return (title) => days.get(titleKey(title)) ?? null;
}
