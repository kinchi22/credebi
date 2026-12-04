import { v7 as uuidv7 } from 'uuid';
import {
  accountGroupIdSchema,
  accountIdSchema,
  entryIdSchema,
  userIdSchema,
  type AccountGroupId,
  type AccountId,
  type EntryId,
  type UserId,
} from '@repo/contracts';

export type Identifiers = {
  readonly newUserId: () => UserId;
  readonly newAccountId: () => AccountId;
  readonly newAccountGroupId: () => AccountGroupId;
  readonly newEntryId: () => EntryId;
};

export const uuidIdentifiers: Identifiers = {
  newUserId: () => userIdSchema.parse(uuidv7()),
  newAccountId: () => accountIdSchema.parse(uuidv7()),
  newAccountGroupId: () => accountGroupIdSchema.parse(uuidv7()),
  newEntryId: () => entryIdSchema.parse(uuidv7()),
};
