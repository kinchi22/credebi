import { describe, expect, it } from 'vitest';
import { MESSAGE_FIELD, MESSAGE_MAX_LENGTH, messageToTheOwnerInputSchema } from './message-to-the-owner';

describe('messageToTheOwnerInputSchema', () => {
  it('keeps the message exactly as written, leaving the trimming to the use case', () => {
    expect(messageToTheOwnerInputSchema.parse({ message: '  hello  ' })).toEqual({
      message: '  hello  ',
    });
  });

  it('rejects input with no message', () => {
    expect(messageToTheOwnerInputSchema.safeParse({}).success).toBe(false);
  });

  it('names the field the message is written in', () => {
    expect(MESSAGE_FIELD).toBe('message');
    expect(messageToTheOwnerInputSchema.parse({ [MESSAGE_FIELD]: 'x' })).toEqual({ message: 'x' });
  });

  it('allows five thousand characters', () => {
    expect(MESSAGE_MAX_LENGTH).toBe(5000);
  });
});
