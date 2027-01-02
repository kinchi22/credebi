export type TrendChoice = {
  readonly mark: (renderId: string) => void;
  readonly recall: (renderId: string) => boolean | undefined;
  readonly arrive: (renderId: string, saved: boolean) => void;
  readonly takesUp: (renderId: string, saved: boolean) => boolean;
  readonly show: (expanded: boolean) => void;
  readonly save: (expanded: boolean, kept: Promise<boolean>) => void;
};

export function createTrendChoice(): TrendChoice {
  const marked = new Map<string, number>();
  let chosenAt = 0;
  let shown: boolean | undefined;
  let stored: boolean | undefined;
  let unanswered = 0;

  const isNewer = (renderId: string): boolean => (marked.get(renderId) ?? Infinity) > chosenAt;

  return {
    mark: (renderId) => {
      if (!marked.has(renderId)) {
        marked.set(renderId, marked.size + 1);
      }
    },
    recall: (renderId) => (unanswered === 0 && isNewer(renderId) ? undefined : shown),
    arrive: (renderId, saved) => {
      if (unanswered === 0 && isNewer(renderId)) {
        stored = saved;
        chosenAt = marked.size;
      }
    },
    takesUp: (renderId, saved) => unanswered === 0 && isNewer(renderId) && saved !== stored,
    show: (expanded) => {
      shown = expanded;
      chosenAt = marked.size;
    },
    save: (expanded, kept) => {
      unanswered += 1;
      const answered = (wasKept: boolean): void => {
        unanswered -= 1;
        chosenAt = marked.size;
        if (wasKept) {
          stored = expanded;
        }
      };
      kept.then(answered, () => {
        answered(false);
      });
    },
  };
}
