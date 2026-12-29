import { z } from 'zod';

export const assistantStateSchema = z.enum(['conversation', 'no_access', 'unavailable']);

export type AssistantState = z.infer<typeof assistantStateSchema>;
