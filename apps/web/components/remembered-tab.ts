export const CATEGORIES = ['year', 'quarter', 'month', 'relative'] as const;

export type Category = (typeof CATEGORIES)[number];

export const FIRST_CATEGORY: Category = 'month';

export type TabStore = {
  readonly getItem: (key: string) => string | null;
  readonly setItem: (key: string, value: string) => void;
};

const browserStore = (): TabStore => window.localStorage;

const keyOf = (screen: string): string => `date-presets-tab:${screen}`;

export function rememberedTab(screen: string, store: () => TabStore = browserStore): Category {
  try {
    const value = store().getItem(keyOf(screen));
    return CATEGORIES.find((category) => category === value) ?? FIRST_CATEGORY;
  } catch {
    return FIRST_CATEGORY;
  }
}

export function rememberTab(screen: string, category: Category, store: () => TabStore = browserStore): void {
  try {
    store().setItem(keyOf(screen), category);
  } catch {
    return;
  }
}
