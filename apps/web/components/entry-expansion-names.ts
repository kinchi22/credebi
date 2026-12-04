const ENTRY_CLASS = 'entry-expansion';

const LINE_CLASS = 'entry-expansion-line';

const LINE_SELECTOR = 'li';

function name(element: HTMLElement, transitionName: string, transitionClass: string): () => void {
  element.style.viewTransitionName = transitionName;
  element.style.viewTransitionClass = transitionClass;
  return () => {
    element.style.viewTransitionName = '';
    element.style.viewTransitionClass = '';
  };
}

function seenBelow(entry: HTMLElement, viewportHeight: number): HTMLElement[] {
  const below: HTMLElement[] = [];
  for (let next = entry.nextElementSibling; next instanceof HTMLElement; next = next.nextElementSibling) {
    if (next.getBoundingClientRect().top >= viewportHeight) break;
    below.push(next);
  }
  return below;
}

export function nameForExpansion(entry: HTMLElement, viewportHeight: number): () => void {
  const lines = [...entry.querySelectorAll<HTMLElement>(LINE_SELECTOR)];
  const clears = [
    name(entry, `${ENTRY_CLASS}-toggled`, ENTRY_CLASS),
    ...lines.map((line, index) => name(line, `${LINE_CLASS}-${String(index)}`, LINE_CLASS)),
    ...seenBelow(entry, viewportHeight).map((below, index) =>
      name(below, `${ENTRY_CLASS}-below-${String(index)}`, ENTRY_CLASS),
    ),
  ];
  return () => {
    for (const clear of clears) clear();
  };
}
