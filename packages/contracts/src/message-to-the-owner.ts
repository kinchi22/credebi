import { z } from 'zod';

export const MESSAGE_MAX_LENGTH = 5000;

export const MESSAGE_FIELD = 'message';

export const messageToTheOwnerInputSchema = z.object({
  message: z.string(),
});

export type MessageToTheOwnerInput = z.infer<typeof messageToTheOwnerInputSchema>;
