export type TrendChoice = {
  readonly recall: (render: string) => boolean | undefined;
  readonly record: (render: string, expanded: boolean) => void;
};

export function createTrendChoice(): TrendChoice {
  const shown = new Set<string>();
  let last: boolean | undefined;
  return {
    recall: (render) => (shown.has(render) ? last : undefined),
    record: (render, expanded) => {
      shown.add(render);
      last = expanded;
    },
  };
}
