export type HeldTrend<Criteria, Answer> = {
  readonly criteria: Criteria;
  readonly answer: Answer;
};

export function heldForRender<Criteria, Answer>(
  held: HeldTrend<Criteria, Answer> | undefined,
  wanted: boolean,
  criteria: Criteria,
): HeldTrend<Criteria, Answer> | undefined {
  return wanted && held?.criteria === criteria ? held : undefined;
}
