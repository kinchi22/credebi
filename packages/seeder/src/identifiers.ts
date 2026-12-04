import { v7 as uuidv7 } from 'uuid';
import {
  accountGroupIdSchema,
  accountIdSchema,
  userIdSchema,
  type AccountGroupId,
  type AccountId,
  type UserId,
} from '@repo/contracts';

export type Identifiers = {
  readonly newUserId: () => UserId;
  readonly newAccountId: () => AccountId;
  readonly newAccountGroupId: () => AccountGroupId;
};

export const uuidIdentifiers: Identifiers = {
  newUserId: () => userIdSchema.parse(uuidv7()),
  newAccountId: () => accountIdSchema.parse(uuidv7()),
  newAccountGroupId: () => accountGroupIdSchema.parse(uuidv7()),
};
