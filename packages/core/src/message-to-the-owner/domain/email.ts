import { type Language, type UserId } from '@repo/contracts';

export type Email = {
  readonly replyTo: string;
  readonly subject: string;
  readonly text: string;
};

export type Sender = {
  readonly id: UserId;
  readonly email: string;
  readonly name: string | null;
  readonly language: Language;
};

const oneLine = (text: string): string => text.replace(/\s+/g, ' ').trim();

export function emailFrom(sender: Sender, message: string): Email {
  const name = sender.name === null ? '' : oneLine(sender.name);
  return {
    replyTo: sender.email,
    subject: `Message from ${name === '' ? sender.email : name}`,
    text: `${message}\n\n--\nUser id: ${sender.id}\nLanguage: ${sender.language}\n`,
  };
}
