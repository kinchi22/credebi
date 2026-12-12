import { describe, expect, it } from 'vitest';
import { isOk } from '@repo/contracts';
import { createRecordingMailer } from './recording-mailer';

const EMAIL = { replyTo: 'ada@example.com', subject: 'Message from Ada', text: 'Hello' };

describe('createRecordingMailer', () => {
  it('records each email it is given, in order, and answers that it was sent', async () => {
    const mailer = createRecordingMailer();
    const second = { ...EMAIL, text: 'Again' };

    const first = await mailer.send(EMAIL);
    await mailer.send(second);

    expect(isOk(first)).toBe(true);
    expect(mailer.sent()).toEqual([EMAIL, second]);
  });

  it('records nothing until something is sent', () => {
    expect(createRecordingMailer().sent()).toEqual([]);
  });
});
