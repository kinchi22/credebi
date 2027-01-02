export type HeldTrend<Answer> = {
  readonly renderId: string;
  readonly answer: Answer;
};

export function heldForRender<Answer extends { readonly outcome: string }>(
  held: HeldTrend<Answer> | undefined,
  renderId: string,
  expanded: boolean,
): HeldTrend<Answer> | undefined {
  if (held?.renderId !== renderId) {
    return undefined;
  }
  return expanded || held.answer.outcome !== 'unavailable' ? held : undefined;
}
