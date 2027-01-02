import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  ASSISTANT,
  cards,
  cardStatus,
  freshRef,
  MESSAGES,
  openAssistant,
  post,
  postButton,
  propose,
  PROPOSALS_TALLER_THAN_SHORT,
  send,
  SHORT,
  showButton,
  strip,
  TALL,
  withRef,
  POSTED,
  REPLACED,
} from './assistant';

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

async function manyProposals(page: Page): Promise<void> {
  await openAssistant(page);
  await page.setViewportSize(TALL);
  for (let proposal = 0; proposal < PROPOSALS_TALLER_THAN_SHORT; proposal += 1) await propose(page, MESSAGES.lunch, freshRef());
}

test('shows no strip while every unposted card has its Post button on screen', async ({ page }) => {
  test.slow();
  await manyProposals(page);

  for (const card of await cards(page).all()) await expect(postButton(card)).toBeInViewport({ ratio: 1 });
  await expect(strip(page)).toHaveCount(0);
});

test('counts the unposted cards off screen, and takes the User to the first of them', async ({ page }) => {
  test.slow();
  await manyProposals(page);
  await page.setViewportSize(SHORT);
  await postButton(cards(page).last()).scrollIntoViewIfNeeded();
  await expect(postButton(cards(page).first())).not.toBeInViewport({ ratio: 1 });
  await expectStripToCount(page);

  await showButton(page).click();

  await expect(cards(page).first()).toBeFocused();
  await expect(cards(page).first()).toBeInViewport();
  await expectStripToCount(page);
});

test('drops the strip once every card is posted', async ({ page }) => {
  test.slow();
  await manyProposals(page);
  await page.setViewportSize(SHORT);
  await expectStripToCount(page);

  for (const card of await cards(page).all()) await post(card);

  await expect(cardStatus(cards(page).first())).toHaveText(POSTED);
  await expect(strip(page)).toHaveCount(0);
});

test('leaves a replaced card out of the count', async ({ page }) => {
  test.slow();
  await openAssistant(page);
  await page.setViewportSize(TALL);
  const ref = freshRef();
  await propose(page, MESSAGES.lunch, ref);
  await send(page, withRef(MESSAGES.correct, ref));
  await expect(cards(page).first()).toContainText(REPLACED);
  for (let proposal = 0; proposal < PROPOSALS_TALLER_THAN_SHORT - 1; proposal += 1) await propose(page, MESSAGES.lunch, freshRef());

  await page.setViewportSize(SHORT);
  await postButton(cards(page).last()).scrollIntoViewIfNeeded();

  await expect(cards(page).first()).not.toBeInViewport();
  await expectStripToCount(page);
});
