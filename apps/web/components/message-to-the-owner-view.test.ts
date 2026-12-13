import { describe, expect, it } from 'vitest';
import { UNSENT, characterCount, messageView, type MessageCopy, type MessageState } from './message-to-the-owner-view';

const copy: MessageCopy = {
  label: 'Message',
  send: 'Send',
  sending: 'Sending...',
  sent: 'Sent to the owner.',
  empty: 'Write a message first.',
  tooLong: 'Keep it to 5000 characters.',
  failed: 'It could not be sent. Try again.',
};

const view = (state: MessageState, pending = false) => messageView(state, pending, copy);

describe('UNSENT', () => {
  it('is an empty form with nothing sent yet', () => {
    expect(UNSENT).toEqual({ outcome: 'idle', text: '', sends: 0 });
  });
});

describe('characterCount', () => {
  it('reads the length against the limit', () => {
    expect(characterCount(0)).toEqual({ text: '0 / 5000', over: false });
    expect(characterCount(1234)).toEqual({ text: '1234 / 5000', over: false });
  });

  it('is not over at the limit and is over one past it', () => {
    expect(characterCount(5000).over).toBe(false);
    expect(characterCount(5001)).toEqual({ text: '5001 / 5000', over: true });
  });
});

describe('messageView', () => {
  it('shows an error and keeps the text when delivery failed', () => {
    const shown = view({ outcome: 'failed', text: 'My question', sends: 0 });

    expect(shown.error).toBe(copy.failed);
    expect(shown.text).toBe('My question');
    expect(shown.confirmation).toBeUndefined();
  });

  it('shows the reason an empty message was refused, with no confirmation', () => {
    const shown = view({ outcome: 'empty', text: '   ', sends: 0 });

    expect(shown.error).toBe(copy.empty);
    expect(shown.confirmation).toBeUndefined();
  });

  it('shows the reason a long message was refused, keeping the text', () => {
    const shown = view({ outcome: 'too-long', text: 'long text', sends: 0 });

    expect(shown.error).toBe(copy.tooLong);
    expect(shown.text).toBe('long text');
  });

  it('confirms a sent message and shows the form empty and fresh', () => {
    const before = view({ outcome: 'failed', text: 'draft', sends: 0 });
    const after = view({ outcome: 'sent', text: '', sends: 1 });

    expect(after.confirmation).toBe(copy.sent);
    expect(after.error).toBeUndefined();
    expect(after.text).toBe('');
    expect(after.fieldKey).not.toBe(before.fieldKey);
  });

  it('keeps the same field while a refusal follows a refusal', () => {
    expect(view({ outcome: 'empty', text: '', sends: 2 }).fieldKey).toBe(
      view({ outcome: 'failed', text: 'x', sends: 2 }).fieldKey,
    );
  });

  it('shows neither confirmation nor error before anything is sent', () => {
    const shown = view(UNSENT);

    expect(shown.confirmation).toBeUndefined();
    expect(shown.error).toBeUndefined();
  });

  it('disables the button and says it is sending while a message is on its way', () => {
    expect(view(UNSENT, true)).toMatchObject({ buttonDisabled: true, buttonLabel: copy.sending });
    expect(view(UNSENT)).toMatchObject({ buttonDisabled: false, buttonLabel: copy.send });
  });
});
