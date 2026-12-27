import { test } from '@playwright/test';
import { dragCases } from './sheet-tab-drag-cases';
import { PLACES } from './sheet-tab-places';

for (const place of PLACES) {
  for (const { title, run } of dragCases(place)) test(title, run);
}
