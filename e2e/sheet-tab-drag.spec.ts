import { test } from '@playwright/test';
import { dragCases } from './sheet-tab-drag-cases';
import { PLACES } from './sheet-tab-places';
import { swipeCases } from './sheet-tab-swipe-cases';

for (const place of PLACES) {
  const drags = dragCases(place);
  const built = new Set<string>([...drags, ...swipeCases(place)].map(({ kind }) => kind));
  const lost = place.keeps?.filter((kind) => !built.has(kind)) ?? [];
  if (lost.length > 0) throw new Error(`${place.name} keeps ${lost.join(', ')}, which no case there builds`);
  for (const { title, run } of drags) test(title, run);
}
