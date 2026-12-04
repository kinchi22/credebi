const ENTRY_CLASS = 'entry-expansion';

const LINE_CLASS = 'entry-expansion-line';

const LINE_SELECTOR = 'li';

let clearCurrent: (() => void) | undefined;

function name(element: HTMLElement, transitionName: string, transitionClass: string): () => void {
  element.style.viewTransitionName = transitionName;
  element.style.viewTransitionClass = transitionClass;
  return () => {
    element.style.viewTransitionName = '';
    element.style.viewTransitionClass = '';
  };
}

function onScreenBelow(entry: HTMLElement, cutoff: number): HTMLElement[] {
  const below: HTMLElement[] = [];
  for (let next = entry.nextElementSibling; next instanceof HTMLElement; next = next.nextElementSibling) {
    if (next.getBoundingClientRect().top >= cutoff) break;
    below.push(next);
  }
  return below;
}

export function nameForExpansion(entry: HTMLElement, viewportHeight: number, collapsing: boolean): () => void {
  clearCurrent?.();
  const cutoff = collapsing ? viewportHeight + entry.getBoundingClientRect().height : viewportHeight;
  const lines = [...entry.querySelectorAll<HTMLElement>(LINE_SELECTOR)];
  const clears = [
    name(entry, `${ENTRY_CLASS}-toggled`, ENTRY_CLASS),
    ...lines.map((line, index) => name(line, `${LINE_CLASS}-${String(index)}`, LINE_CLASS)),
    ...onScreenBelow(entry, cutoff).map((below, index) =>
      name(below, `${ENTRY_CLASS}-below-${String(index)}`, ENTRY_CLASS),
    ),
  ];
  let cleared = false;
  const clear = (): void => {
    if (cleared) return;
    cleared = true;
    for (const clearOne of clears) clearOne();
  };
  clearCurrent = clear;
  return clear;
}
