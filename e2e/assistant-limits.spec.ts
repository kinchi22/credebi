import { expect, test } from '@playwright/test';
import {
  ageMessagesSent,
  ANSWERS,
  cardOf,
  CONVERSATION_MESSAGE_LIMIT,
  conversation,
  DAILY_MESSAGE_LIMIT,
  failureSaying,
  freshRef,
  MESSAGE_CHARACTER_LIMIT,
  messageBox,
  MESSAGES,
  newConversation,
  openAssistant,
  post,
  propose,
  recordMessagesSent,
  send,
  sendButton,
  withRef,
} from './assistant';
import { sectionError } from './section-states';
import { expectFormTakesInput } from './loading-indicator';

test('takes a message of 2,000 characters and refuses a longer one, keeping it in the field', async ({ page }) => {
  await openAssistant(page);
  await send(page, 'a'.repeat(MESSAGE_CHARACTER_LIMIT));
  await expect(conversation(page)).toContainText(ANSWERS.unmatched);
  const long = 'b'.repeat(MESSAGE_CHARACTER_LIMIT + 1);

  await messageBox(page).fill(long);
  await sendButton(page).click();

  await expect(failureSaying(page, '2,000')).toBeVisible();
  await expect(messageBox(page)).toHaveValue(long);
  await expect(conversation(page)).not.toContainText('bbbbbbbbbb');
});

test('stops a conversation at 30 messages and goes on in a new one', async ({ page }) => {
  test.slow();
  await openAssistant(page);
  for (let sent = 1; sent <= CONVERSATION_MESSAGE_LIMIT; sent += 1) {
    await send(page, `${MESSAGES.unmatched} ${String(sent)}`);
    await expect(conversation(page).getByText(ANSWERS.unmatched)).toHaveCount(sent);
  }

  await messageBox(page).fill('One too many');
  await sendButton(page).click();

  await expect(failureSaying(page, 'New conversation')).toBeVisible();
  await expect(conversation(page)).not.toContainText('One too many');
  await newConversation(page).click();
  await send(page, MESSAGES.unmatched);
  await expect(conversation(page)).toContainText(ANSWERS.unmatched);
});

const AWAY_FROM_THE_SERVER = 'Asia/Kathmandu';

const DAY_IN_MS = 24 * 60 * 60 * 1000;

const clockTime = (instant: number): RegExp => {
  const [hour = 0, minute = 0] = new Intl.DateTimeFormat('en-GB', {
    timeZone: AWAY_FROM_THE_SERVER,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
    .format(instant)
    .split(':')
    .map(Number);
  const minutes = String(minute).padStart(2, '0');
  const twentyFourHour = `${String(hour).padStart(2, '0')}:${minutes}(?!\\d)(?!\\s*[ap]\\.?m)`;
  const twelveHour = `0?${String(hour % 12 || 12)}:${minutes}\\s*${hour < 12 ? 'a' : 'p'}\\.?m`;
  return new RegExp(`(?<![\\d:])(?:${twentyFourHour}|${twelveHour})`, 'i');
};

test.describe('where the User is hours away from the server', () => {
  test.use({ timezoneId: AWAY_FROM_THE_SERVER });

  test('refuses the 51st message in 24 hours, says at what time to go on, and goes on then', async ({ page }) => {
    const identifier = await openAssistant(page);
    const oldest = await recordMessagesSent(identifier, DAILY_MESSAGE_LIMIT - 1);
    await post(await propose(page, MESSAGES.lunch, freshRef()));
    const ref = freshRef();

    await messageBox(page).fill(withRef(MESSAGES.lunch, ref));
    await sendButton(page).click();

    await expect(failureSaying(page, '24 hours')).toContainText(clockTime(oldest + DAY_IN_MS));
    await expect(cardOf(page, ref)).toHaveCount(0);
    await ageMessagesSent(identifier);
    await messageBox(page).fill('');
    await page.reload();
    await expectFormTakesInput(messageBox(page));
    await propose(page, MESSAGES.lunch, ref);
  });
});

test('counts a failed answer against the limit', async ({ page }) => {
  const identifier = await openAssistant(page);
  await recordMessagesSent(identifier, DAILY_MESSAGE_LIMIT - 1);
  await send(page, withRef(MESSAGES.providerDown, freshRef()));
  await expect(sectionError(page)).toHaveText(/\S/);
  const ref = freshRef();

  await messageBox(page).fill(withRef(MESSAGES.lunch, ref));
  await sendButton(page).click();

  await expect(failureSaying(page, '24 hours')).toBeVisible();
  await expect(cardOf(page, ref)).toHaveCount(0);
});
