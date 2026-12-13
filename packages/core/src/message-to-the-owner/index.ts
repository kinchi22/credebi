export type { Email } from './domain/email';

export { createSendMessageToTheOwner } from './application/send-message-to-the-owner';
export type {
  SendMessageToTheOwner,
  SendMessageToTheOwnerDependencies,
} from './application/send-message-to-the-owner';

export type { Mailer } from './ports/mailer';
