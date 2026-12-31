import { expect, test, type Page, type Route } from '@playwright/test';
import {
  ANSWERS,
  ASSISTANT_PATH,
  conversation,
  examples,
  main,
  messageBox,
  openAssistant,
  sendButton,
  SHORT,
} from './assistant';
import { FRAME_MS, FRAMES_OF_SLACK, INDICATOR_LATEST_MS, loadingStatus, SHOWN_AFTER_MS } from './hydration';
import { expectFormTakesInput, loadingIndicator } from './loading-indicator';
import { abortServerActions, holdServerActions } from './routes';
import { sectionError } from './section-states';
import { expectNoSidewaysScroll, PHONE } from './viewport';

const ANIMATION = /\/credi-loading(?!-static)[^/]*\.webp/;

const STILL = /\/credi-loading-static[^/]*\.png/;

const PICTURE_FILE = /\/credi-loading[^/]*\.(webp|png)/;

const SPACE = { width: 172, height: 120 } as const;

const EARLIEST_MS = SHOWN_AFTER_MS - FRAMES_OF_SLACK * FRAME_MS;

const DRAWN_PIXELS = 500;

function recordRequests(page: Page): (file: RegExp) => readonly string[] {
  const requested: string[] = [];
  page.on('request', (request) => {
    requested.push(decodeURIComponent(request.url()));
  });
  return (file) => requested.filter((url) => file.test(url));
}

async function interceptPicture(page: Page, intercept: (route: Route) => Promise<void>): Promise<void> {
  await page.route((url) => PICTURE_FILE.test(decodeURIComponent(url.href)), intercept);
}

async function holdPicture(page: Page): Promise<() => Promise<void>> {
  const held: Route[] = [];
  let released = false;
  await interceptPicture(page, async (route) => {
    if (released) await route.fallback();
    else held.push(route);
  });
  return async () => {
    released = true;
    await Promise.all(held.splice(0).map((route) => route.fallback()));
  };
}

async function openReady(page: Page): Promise<void> {
  await openAssistant(page);
  await expectFormTakesInput(main(page));
}

async function sendMessage(page: Page, message: string): Promise<void> {
  await messageBox(page).fill(message);
  await sendButton(page).click();
}

async function sendHeld(page: Page, message = 'Hello'): Promise<() => void> {
  const held = await holdServerActions(page, ASSISTANT_PATH);
  await sendMessage(page, message);
  return held.release;
}

async function expectSpaceAtTheLeftUnderTheConversation(page: Page): Promise<void> {
  await expect(loadingIndicator(page)).toBeVisible();
  const space = await loadingIndicator(page).boundingBox();
  const said = await conversation(page).boundingBox();
  expect(space).toMatchObject(SPACE);
  expect(space?.x).toBeCloseTo(said?.x ?? Number.NaN, 0);
  expect(space?.y ?? Number.NaN).toBeGreaterThanOrEqual((said?.y ?? Number.NaN) + (said?.height ?? Number.NaN));
}

async function lookAtSpace(page: Page): Promise<string> {
  const clip = await loadingIndicator(page).boundingBox();
  expect(clip).toMatchObject(SPACE);
  const shot = await page.screenshot({ scale: 'css', ...(clip === null ? {} : { clip }) });
  return shot.toString('base64');
}

async function drawnPixels(page: Page): Promise<number> {
  const png = await lookAtSpace(page);
  return page.evaluate<number>(`(async () => {
    const blob = await (await fetch('data:image/png;base64,${png}')).blob();
    const bitmap = await createImageBitmap(blob);
    const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
    context.drawImage(bitmap, 0, 0);
    const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height);
    let drawn = 0;
    for (let at = 0; at < data.length; at += 4) {
      if ([0, 1, 2].some((channel) => Math.abs(data[at + channel] - data[channel]) > 8)) drawn += 1;
    }
    return drawn;
  })()`);
}

async function expectPictureShowing(page: Page): Promise<void> {
  await expectSpaceAtTheLeftUnderTheConversation(page);
  await expect.poll(() => drawnPixels(page)).toBeGreaterThan(DRAWN_PIXELS);
}

async function expectPictureMoving(page: Page): Promise<void> {
  const first = await lookAtSpace(page);
  await expect.poll(() => lookAtSpace(page), { intervals: [110, 170, 230] }).not.toBe(first);
}

async function expectPictureStill(page: Page): Promise<void> {
  const looks = new Set<string>();
  for (let sample = 0; sample < 10; sample += 1) {
    looks.add(await lookAtSpace(page));
    await page.waitForTimeout(130);
  }
  expect(looks.size).toBe(1);
}

async function expectAnswered(page: Page): Promise<void> {
  await expect(conversation(page)).toContainText(ANSWERS.unmatched);
  await expect(loadingIndicator(page)).toHaveCount(0);
  await expect(loadingStatus(page)).toHaveCount(0);
}

type WaitFrame = { readonly space: string | null; readonly message: string };

type Wait = {
  readonly sentAt: number | null;
  readonly shownAt: number | null;
  readonly frames: readonly WaitFrame[];
};

async function recordWait(page: Page): Promise<() => Promise<Wait>> {
  await page.evaluate(`(() => {
    const wait = { sentAt: null, shownAt: null, frames: [] };
    window.__wait = wait;
    document.addEventListener('click', () => { wait.sentAt ??= performance.now(); }, { capture: true, once: true });
    const boxOf = (element) => {
      const { x, y, width, height } = element.getBoundingClientRect();
      return [x, y, width, height].map(Math.round).join(' ');
    };
    const shows = (element) =>
      element.children.length === 0 &&
      element.getClientRects().length > 0 &&
      element.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    const look = () => {
      const log = document.querySelector('[role="log"]');
      if (log !== null && log.children.length === 1) {
        const indicator = document.querySelector('[data-testid="loading-indicator"]');
        wait.frames.push({
          space: indicator === null ? null : boxOf(indicator),
          message: boxOf(log.firstElementChild),
        });
        if (wait.shownAt === null && indicator !== null && [indicator, ...indicator.querySelectorAll('*')].some(shows)) {
          wait.shownAt = performance.now();
        }
      }
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  })()`);
  return () => page.evaluate<Wait>('window.__wait');
}

function expectNothingMoved({ frames }: Wait): void {
  expect(frames.length).toBeGreaterThan(0);
  expect(new Set(frames.map((frame) => frame.message)).size, 'the message stays where it is').toBe(1);
  const spaces = new Set(frames.map((frame) => frame.space));
  expect(spaces.size, 'the space is there from the first frame and stays where it is').toBe(1);
  expect([...spaces][0]).toMatch(new RegExp(` ${String(SPACE.width)} ${String(SPACE.height)}$`));
}

const distanceFromEnd = (page: Page): Promise<{ readonly overflows: boolean; readonly left: number }> =>
  conversation(page).evaluate((log: object) => {
    type Box = { parentElement: Box | null; scrollHeight: number; scrollTop: number; clientHeight: number };
    const { getComputedStyle } = globalThis as unknown as { getComputedStyle: (element: Box) => { overflowY: string } };
    let region = log as Box;
    while (region.parentElement !== null && getComputedStyle(region).overflowY !== 'auto') region = region.parentElement;
    return {
      overflows: region.scrollHeight > region.clientHeight,
      left: Math.round(region.scrollHeight - region.scrollTop - region.clientHeight),
    };
  });

async function expectAtEnd(page: Page): Promise<void> {
  await expect.poll(async () => (await distanceFromEnd(page)).left).toBeLessThan(2);
  expect((await distanceFromEnd(page)).overflows).toBe(true);
}

test('shows Credi moving at the left under the conversation until the answer arrives', async ({ page }) => {
  await openReady(page);

  const release = await sendHeld(page);

  await expectPictureShowing(page);
  await expectPictureMoving(page);
  release();
  await expectAnswered(page);
});

test('takes Credi away when the answer fails', async ({ page }) => {
  await openReady(page);
  await abortServerActions(page, ASSISTANT_PATH);

  const release = await sendHeld(page);

  await expectPictureShowing(page);
  release();
  await expect(sectionError(page)).toHaveText(/\S/);
  await expect(loadingIndicator(page)).toHaveCount(0);
  await expect(loadingStatus(page)).toHaveCount(0);
});

test('shows a still picture under reduced motion and never requests the animation', async ({ page }) => {
  const requestsOf = recordRequests(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openReady(page);

  const release = await sendHeld(page);

  await expectPictureShowing(page);
  await expectPictureStill(page);
  expect(requestsOf(STILL)).not.toEqual([]);
  release();
  await expectAnswered(page);
  expect(requestsOf(ANIMATION)).toEqual([]);
});

test('hides the picture from assistive technology and still announces the wait', async ({ page }) => {
  await openReady(page);

  await sendHeld(page);

  await expectPictureShowing(page);
  await expect(loadingStatus(page)).toHaveCount(1);
  await expect(main(page).getByRole('img')).toHaveCount(0);
});

test('keeps the space from the moment of sending and shows the picture after 300ms without moving anything', async ({
  page,
}) => {
  await openReady(page);
  await messageBox(page).focus();
  const held = await holdServerActions(page, ASSISTANT_PATH);
  await messageBox(page).fill('Hello');
  const waited = await recordWait(page);

  await sendButton(page).click();

  await expectPictureShowing(page);
  const wait = await waited();
  expectNothingMoved(wait);
  expect(wait.sentAt).not.toBeNull();
  expect(wait.shownAt).not.toBeNull();
  const delay = (wait.shownAt ?? 0) - (wait.sentAt ?? 0);
  expect(delay).toBeGreaterThanOrEqual(EARLIEST_MS);
  expect(delay).toBeLessThanOrEqual(INDICATOR_LATEST_MS);
  held.release();
  await expectAnswered(page);
});

test('leaves the space empty while the file is late, and moves nothing when it arrives', async ({ page }) => {
  await openReady(page);
  const releasePicture = await holdPicture(page);
  const held = await holdServerActions(page, ASSISTANT_PATH);
  await messageBox(page).fill('Hello');
  const waited = await recordWait(page);

  await sendButton(page).click();

  await expectSpaceAtTheLeftUnderTheConversation(page);
  expect(await drawnPixels(page), 'neither a ring nor a broken-image mark').toBe(0);
  await releasePicture();
  await expect.poll(() => drawnPixels(page)).toBeGreaterThan(DRAWN_PIXELS);
  expectNothingMoved(await waited());
  held.release();
  await expectAnswered(page);
});

for (const { name, intercept } of [
  { name: 'is still late', intercept: (): Promise<void> => new Promise<void>(() => undefined) },
  { name: 'cannot be fetched', intercept: (route: Route): Promise<void> => route.abort() },
]) {
  test(`leaves the space empty and lets the answer arrive when the file ${name}`, async ({ page }) => {
    await openReady(page);
    const requestsOf = recordRequests(page);
    await interceptPicture(page, intercept);

    const release = await sendHeld(page);

    await expectSpaceAtTheLeftUnderTheConversation(page);
    await expect.poll(() => requestsOf(ANIMATION)).not.toEqual([]);
    expect(await drawnPixels(page), 'neither a ring nor a broken-image mark').toBe(0);
    release();
    await expectAnswered(page);
  });
}

for (const { name, viewport } of [
  { name: 'in a short viewport', viewport: SHORT },
  { name: 'at a compact width', viewport: { width: PHONE.width, height: 640 } },
]) {
  test(`keeps the end of the conversation in view as the wait starts and ends ${name}`, async ({ page }) => {
    await openReady(page);
    await page.setViewportSize(viewport);
    await sendMessage(page, Array.from({ length: 30 }, () => 'and again').join('\n'));
    await expectAnswered(page);
    await expectAtEnd(page);

    const release = await sendHeld(page);

    await expectSpaceAtTheLeftUnderTheConversation(page);
    await expect(loadingIndicator(page)).toBeInViewport({ ratio: 1 });
    await expectAtEnd(page);
    await expectNoSidewaysScroll(page);
    release();
    await expect(conversation(page).getByText(ANSWERS.unmatched)).toHaveCount(2);
    await expect(loadingIndicator(page)).toHaveCount(0);
    await expectAtEnd(page);
  });
}

for (const { name, focus } of [
  { name: 'the message field takes focus', focus: (page: Page) => messageBox(page).focus() },
  { name: 'an example is pressed', focus: (page: Page) => examples(page).first().click() },
]) {
  test(`fetches the animation when ${name}, before anything is sent and not before`, async ({ page }) => {
    const requestsOf = recordRequests(page);
    await openReady(page);
    await page.waitForLoadState('networkidle');
    expect(requestsOf(PICTURE_FILE)).toEqual([]);

    await focus(page);

    await expect(messageBox(page)).toBeFocused();
    await expect.poll(() => requestsOf(ANIMATION)).not.toEqual([]);
    await expect(conversation(page)).toHaveText('');
  });
}

test('fetches only the still picture on focus under reduced motion', async ({ page }) => {
  const requestsOf = recordRequests(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openReady(page);
  await page.waitForLoadState('networkidle');
  expect(requestsOf(PICTURE_FILE)).toEqual([]);

  await messageBox(page).focus();

  await expect.poll(() => requestsOf(STILL)).not.toEqual([]);
  await page.waitForLoadState('networkidle');
  expect(requestsOf(ANIMATION)).toEqual([]);
});
