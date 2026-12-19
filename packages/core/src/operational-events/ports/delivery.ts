import { type Message } from '../domain/message';

export type Delivery = (message: Message) => Promise<void>;

export type Scheduler = (task: () => Promise<void>) => void;
