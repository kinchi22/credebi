export type SectionAction = {
  readonly expect: () => void;
  readonly forget: () => void;
  readonly claim: () => boolean;
};

export function createSectionAction(): SectionAction {
  let awaited = false;
  return {
    expect: () => {
      awaited = true;
    },
    forget: () => {
      awaited = false;
    },
    claim: () => {
      const held = awaited;
      awaited = false;
      return held;
    },
  };
}

export async function watched<Answer extends { readonly outcome: string }>(
  section: SectionAction,
  act: () => Promise<Answer>,
): Promise<Answer> {
  section.expect();
  try {
    const answer = await act();
    if (answer.outcome === 'rejected') section.forget();
    return answer;
  } catch (thrown) {
    section.forget();
    throw thrown;
  }
}
