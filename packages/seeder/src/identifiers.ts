import { v7 as uuidv7 } from 'uuid';
import {
  accountGroupIdSchema,
  accountIdSchema,
  entryIdSchema,
  entryTemplateIdSchema,
  userIdSchema,
  type AccountGroupId,
  type AccountId,
  type EntryId,
  type EntryTemplateId,
  type UserId,
} from '@repo/contracts';

export type Identifiers = {
  readonly newUserId: () => UserId;
  readonly newAccountId: () => AccountId;
  readonly newAccountGroupId: () => AccountGroupId;
  readonly newEntryId: () => EntryId;
  readonly newEntryTemplateId: () => EntryTemplateId;
};

export const uuidIdentifiers: Identifiers = {
  newUserId: () => userIdSchema.parse(uuidv7()),
  newAccountId: () => accountIdSchema.parse(uuidv7()),
  newAccountGroupId: () => accountGroupIdSchema.parse(uuidv7()),
  newEntryId: () => entryIdSchema.parse(uuidv7()),
  newEntryTemplateId: () => entryTemplateIdSchema.parse(uuidv7()),
};

export type IssuedIds = {
  readonly accounts: AccountId[];
  readonly groups: AccountGroupId[];
};

export function recordIdentifiers(identifiers: Identifiers): {
  readonly identifiers: Identifiers;
  readonly issued: IssuedIds;
} {
  const issued: IssuedIds = { accounts: [], groups: [] };
  return {
    issued,
    identifiers: {
      ...identifiers,
      newAccountId: () => {
        const id = identifiers.newAccountId();
        issued.accounts.push(id);
        return id;
      },
      newAccountGroupId: () => {
        const id = identifiers.newAccountGroupId();
        issued.groups.push(id);
        return id;
      },
    },
  };
}
