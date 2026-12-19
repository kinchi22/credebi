export const leavesTo = (href: string, current: string): boolean => {
  const target = new URL(href, current);
  const here = new URL(current);
  return target.origin !== here.origin || target.pathname !== here.pathname || target.search !== here.search;
};
