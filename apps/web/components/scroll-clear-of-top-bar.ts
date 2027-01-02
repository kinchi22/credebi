import { CLEAR_OF_TOP_BAR } from './top-bar-classes';

export function scrollClearOfTopBar(row: Element | null | undefined): void {
  row?.classList.add(CLEAR_OF_TOP_BAR);
  row?.scrollIntoView({ block: 'nearest' });
  row?.classList.remove(CLEAR_OF_TOP_BAR);
}
