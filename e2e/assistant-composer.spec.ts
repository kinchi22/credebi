import { expect, test, type Locator } from '@playwright/test';
import {
  ANSWERS,
  ASSISTANT_PATH,
  conversation,
  linesOf,
  messageBox,
  MESSAGES,
  openAssistant,
  openAssistantIn,
  sendButton,
} from './assistant';
import { holdServerActions } from './routes';
import { boxOf } from './accounts';
import { heightOf } from './sheet-panels';

type Handle = Awaited<ReturnType<Locator['elementHandle']>>;

const isOneControl = (field: Locator, button: Handle): Promise<boolean> =>
  field.evaluate(
    (box: object, send: object | null) => {
      type Found = {
        parentElement: Found | null;
        getBoundingClientRect: () => { left: number; right: number; top: number; bottom: number };
      };
      type Style = { borderTopWidth: string; borderTopStyle: string; borderTopColor: string };
      const { getComputedStyle } = globalThis as unknown as { getComputedStyle: (element: Found) => Style };
      const framed = (element: Found): boolean => {
        const { borderTopWidth, borderTopStyle, borderTopColor } = getComputedStyle(element);
        return parseFloat(borderTopWidth) > 0 && borderTopStyle !== 'none' && !/^rgba\(.*, 0\)$|^transparent$/.test(borderTopColor);
      };
      let frame: Found | null = box as Found;
      while (frame !== null && !framed(frame)) frame = frame.parentElement;
      if (frame === null || send === null) return false;
      const outer = frame.getBoundingClientRect();
      return [box as Found, send as Found].every((part) => {
        const { left, right, top, bottom } = part.getBoundingClientRect();
        return left >= outer.left - 1 && right <= outer.right + 1 && top >= outer.top - 1 && bottom <= outer.bottom + 1;
      });
    },
    button,
  );

const lookOf = (button: Locator): Promise<string> =>
  button.evaluate((element: object) => {
    type Style = { opacity: string; color: string; backgroundColor: string; filter: string };
    const { getComputedStyle } = globalThis as unknown as { getComputedStyle: (of: object) => Style };
    const icon = (element as { querySelector: (selector: string) => object | null }).querySelector('svg');
    return [element, ...(icon === null ? [] : [icon])]
      .map((part) => {
        const { opacity, color, backgroundColor, filter } = getComputedStyle(part);
        return [opacity, color, backgroundColor, filter].join(' ');
      })
      .join(' ');
  });

for (const language of ['en', 'ko', 'ja'] as const) {
  test(`holds a named field with a placeholder and a named icon button to send in one control in ${language}`, async ({ page }) => {
    await openAssistantIn(page, language);
    const field = messageBox(page, language);
    const button = sendButton(page, language);

    await expect(field).toHaveAttribute('placeholder', /\S/);
    await expect(button).toBeVisible();
    await expect(button.locator('svg')).toHaveCount(1);
    const box = await boxOf(button, 'the send button');
    expect(box.width / box.height, 'an icon, not a word').toBeLessThanOrEqual(1.25);
    const handle = await button.elementHandle();
    expect(await isOneControl(field, handle), 'the frame round the field holds the button too').toBe(true);
  });
}

test('disables the send button, visibly too, while the field is empty or blank', async ({ page }) => {
  await openAssistant(page);
  const field = messageBox(page);
  const button = sendButton(page);
  await expect(button).toBeDisabled();
  const disabled = await lookOf(button);

  await field.fill(MESSAGES.unmatched);
  await expect(button).toBeEnabled();
  await expect.poll(() => lookOf(button)).not.toBe(disabled);

  await field.fill('  \n  ');
  await expect(button).toBeDisabled();
  await expect.poll(() => lookOf(button)).toBe(disabled);
});

test('disables the send button, visibly too, while an answer is awaited', async ({ page }) => {
  await openAssistant(page);
  const held = await holdServerActions(page, ASSISTANT_PATH);
  await messageBox(page).fill(MESSAGES.unmatched);
  await expect(sendButton(page)).toBeEnabled();
  const enabled = await lookOf(sendButton(page));
  await messageBox(page).press('Enter');
  await expect(conversation(page)).toContainText(MESSAGES.unmatched);

  await messageBox(page).fill('and again');
  await expect(sendButton(page)).toBeDisabled();
  await expect.poll(() => lookOf(sendButton(page))).not.toBe(enabled);

  held.release();
  await expect(conversation(page)).toContainText(ANSWERS.unmatched);
  await expect(sendButton(page)).toBeEnabled();
  await expect.poll(() => lookOf(sendButton(page))).toBe(enabled);
});

test('grows the field with its content to a maximum height, scrolls inside it, and shrinks it once sent', { tag: '@webkit' }, async ({ page }) => {
  await openAssistant(page);
  const field = messageBox(page);
  await field.fill('and again');
  const one = await heightOf(field);

  await field.fill(linesOf(4));
  await expect.poll(() => heightOf(field)).toBeGreaterThan(one);

  await field.fill(linesOf(40));
  await expect.poll(() => heightOf(field)).toBeGreaterThan(one);
  const most = await heightOf(field);
  await field.fill(linesOf(80));
  expect(await heightOf(field)).toBeCloseTo(most, 0);
  expect(most).toBeLessThanOrEqual(360);
  expect(
    await field.evaluate((box: object) => {
      const { getComputedStyle } = globalThis as unknown as { getComputedStyle: (of: object) => { overflowY: string } };
      const input = box as { scrollHeight: number; clientHeight: number; scrollTop: number };
      input.scrollTop = input.scrollHeight;
      return /auto|scroll/.test(getComputedStyle(box).overflowY) && input.scrollTop > 0;
    }),
    'the field scrolls inside',
  ).toBe(true);

  await field.press('Enter');

  await expect(conversation(page)).toContainText(ANSWERS.unmatched);
  await expect(field).toHaveValue('');
  await expect.poll(() => heightOf(field)).toBeCloseTo(one, 0);
});
