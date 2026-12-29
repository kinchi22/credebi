import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  ASSISTANT,
  cards,
  freshRef,
  MESSAGES,
  openAssistant,
  post,
  postButton,
  propose,
  strip,
} from './assistant';

const TALL = { width: 1280, height: 3000 };
const SHORT = { width: 1280, height: 520 };

type Observable = {
  readonly ownerDocument: {
    readonly defaultView: {
      readonly IntersectionObserver: new (
        report: (entries: readonly { readonly intersectionRatio: number }[]) => void,
      ) => { observe: (element: unknown) => void; disconnect: () => void };
    };
  };
};

const fullyVisible = (button: Locator): Promise<boolean> =>
  button.evaluate(
    (element: Observable) =>
      new Promise<boolean>((resolve) => {
        const observer = new element.ownerDocument.defaultView.IntersectionObserver(([entry]) => {
          observer.disconnect();
          resolve((entry?.intersectionRatio ?? 0) >= 0.99);
        });
        observer.observe(element);
      }),
  );

async function offScreen(page: Page): Promise<number> {
  const buttons = await cards(page)
    .getByRole('button', { name: ASSISTANT.en.post, exact: true })
    .all();
  const visible = await Promise.all(buttons.map(fullyVisible));
  return visible.filter((shown) => !shown).length;
}

async function expectStripToCount(page: Page): Promise<void> {
  await expect(async () => {
    const count = await offScreen(page);
    expect(count).toBeGreaterThan(0);
    await expect(strip(page)).toContainText(new RegExp(`(?<!\\d)${String(count)}(?!\\d)`), { timeout: 1000 });
  }).toPass();
}

async function threeProposals(page: Page): Promise<void> {
  await openAssistant(page);
  await page.setViewportSize(TALL);
  for (let proposal = 0; proposal < 3; proposal += 1) await propose(page, MESSAGES.lunch, freshRef());
}

test('shows no strip while every unposted card has its Post button on screen', async ({ page }) => {
  await threeProposals(page);

  for (const card of await cards(page).all()) await expect(postButton(card)).toBeInViewport({ ratio: 1 });
  await expect(strip(page)).toHaveCount(0);
});

test('counts the unposted cards off screen, and takes the User to the first of them', async ({ page }) => {
  await threeProposals(page);
  await page.setViewportSize(SHORT);
  await postButton(cards(page).last()).scrollIntoViewIfNeeded();
  await expect(postButton(cards(page).first())).not.toBeInViewport({ ratio: 1 });
  await expectStripToCount(page);

  await strip(page).getByRole('button', { name: ASSISTANT.en.show, exact: true }).click();

  await expect(cards(page).first()).toBeFocused();
  await expect(cards(page).first()).toBeInViewport();
  await expectStripToCount(page);
});

test('drops the strip once every card is posted', async ({ page }) => {
  await threeProposals(page);
  await page.setViewportSize(SHORT);
  await expectStripToCount(page);

  for (const card of await cards(page).all()) await post(card);

  await expect(cards(page).first()).toContainText(ASSISTANT.en.posted);
  await expect(strip(page)).toHaveCount(0);
});
