import { expect, test, type Page } from '@playwright/test';
import { fixToday, openPicker, picker, presetChoice, reveal, type Category } from './date-presets';
import { shownDay } from './day-input';
import {
  expectBothDisabled,
  expectBothEnabled,
  openRange,
  STEP_SCREENS,
  type Range,
  type StepScreen,
} from './period-step';
import { queryOf } from './routes';
import { BOOKS_OPEN, signIn } from './session';
import { selectTab } from './tabs';

const UNFINISHED = {
  day: [
    ['incomplete', '2026050'],
    ['not a real day', '20260230'],
  ],
  month: [
    ['incomplete', '20260'],
    ['not a real month', '202613'],
  ],
} as const;

const emptyOrHalfTyped = (screen: StepScreen): readonly string[] => ['', UNFINISHED[screen.unit][0][1]];

type Preset = { readonly within: Category; readonly name: string; readonly range: (screen: StepScreen) => Range };

const quarter = (name: string, first: string, last: string, lastDay: string): Preset => ({
  within: 'Quarter',
  name,
  range: (screen) => (screen.unit === 'month' ? [first, last] : [`${first}-01`, `${last}-${lastDay}`]),
});

const SHOWN_QUARTER = quarter('Q2 2026', '2026-04', '2026-06', '30');

const OTHER_QUARTER = quarter('Q3 2026', '2026-07', '2026-09', '30');

async function pickPreset(page: Page, { within, name }: Preset): Promise<void> {
  const dialog = await openPicker(page);
  await selectTab(dialog, within);
  await reveal(dialog, within, name);
  await presetChoice(dialog, name).click();
  await expect(picker(page)).toBeHidden();
}

async function expectRestoredBy(page: Page, screen: StepScreen, preset: Preset, before: Range): Promise<void> {
  for (const [index, field] of screen.fields.entries()) {
    for (const typed of emptyOrHalfTyped(screen)) {
      await test.step(`field ${String(index)} holding "${typed}"`, async () => {
        await openRange(page, screen, before);
        await field(page).fill(typed);
        await expectBothDisabled(page);

        await pickPreset(page, preset);

        await screen.expectRange(page, preset.range(screen));
        await expectBothEnabled(page);
      });
    }
  }
}

for (const screen of STEP_SCREENS) {
  test.describe(`${screen.name}: a Date preset over an unfinished field`, () => {
    test.beforeEach(async ({ page }) => {
      await signIn(page, { accountsStartOn: BOOKS_OPEN });
      await fixToday(page, '2026-09-15');
    });

    test('enables both period buttons and fills another range', async ({ page }) => {
      await expectRestoredBy(page, screen, OTHER_QUARTER, SHOWN_QUARTER.range(screen));
    });

    test('enables both period buttons and fills the range already shown', async ({ page }) => {
      await expectRestoredBy(page, screen, SHOWN_QUARTER, SHOWN_QUARTER.range(screen));
    });

    test('enables both period buttons and fills the range again for the preset already applied', async ({ page }) => {
      await openRange(page, screen, SHOWN_QUARTER.range(screen));
      await pickPreset(page, OTHER_QUARTER);
      await expect.poll(() => queryOf(page).has('preset')).toBe(true);
      await screen.expectRange(page, OTHER_QUARTER.range(screen));
      const address = page.url();

      for (const [index, field] of screen.fields.entries()) {
        for (const typed of emptyOrHalfTyped(screen)) {
          await test.step(`field ${String(index)} holding "${typed}"`, async () => {
            await field(page).fill(typed);
            await expectBothDisabled(page);

            await pickPreset(page, OTHER_QUARTER);

            await screen.expectRange(page, OTHER_QUARTER.range(screen));
            await expectBothEnabled(page);
            await expect(page).toHaveURL(address);
          });
        }
      }
    });
  });
}

for (const screen of STEP_SCREENS) {
  for (const [what, typed] of UNFINISHED[screen.unit]) {
    test(`disables both period buttons on ${screen.name} while a field is ${what}`, async ({ page }) => {
      await signIn(page, { accountsStartOn: BOOKS_OPEN });
      const range = screen.shown;
      await openRange(page, screen, range);
      await expectBothEnabled(page);

      for (const [index, field] of screen.fields.entries()) {
        await field(page).fill(typed);
        await expectBothDisabled(page);

        await field(page).fill(shownDay(range[index] ?? ''));
        await expectBothEnabled(page);
      }
    });
  }
}
