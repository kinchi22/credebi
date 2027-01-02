export type HeldTrend<Answer> = {
  readonly render: string;
  readonly answer: Answer;
};

export function heldForRender<Answer extends { readonly outcome: string }>(
  held: HeldTrend<Answer> | undefined,
  render: string,
  expanded: boolean,
): HeldTrend<Answer> | undefined {
  if (held?.render !== render) {
    return undefined;
  }
  return expanded || held.answer.outcome !== 'unavailable' ? held : undefined;
}
