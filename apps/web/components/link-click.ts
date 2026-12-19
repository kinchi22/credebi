export type ClickOnLink = {
  readonly button: number;
  readonly metaKey: boolean;
  readonly ctrlKey: boolean;
  readonly shiftKey: boolean;
  readonly altKey: boolean;
};

export const staysInThisTab = ({ button, metaKey, ctrlKey, shiftKey, altKey }: ClickOnLink): boolean =>
  button === 0 && !metaKey && !ctrlKey && !shiftKey && !altKey;

export const leavesTo = (href: string, current: string): boolean => {
  const target = new URL(href, current);
  const here = new URL(current);
  return target.origin !== here.origin || target.pathname !== here.pathname || target.search !== here.search;
};
