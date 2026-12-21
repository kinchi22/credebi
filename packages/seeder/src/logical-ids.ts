import { accountGroupIdSchema, accountIdSchema, entryIdSchema, entryTemplateIdSchema } from '@repo/contracts';
import { type Identifiers } from './identifiers';

export type LogicalIds = Pick<Identifiers, 'newAccountId' | 'newAccountGroupId' | 'newEntryId' | 'newEntryTemplateId'>;

const logicalUuid = (namespace: number, index: number): string =>
  `${namespace.toString(16).padStart(8, '0')}-0000-7000-8000-${index.toString(16).padStart(12, '0')}`;

export function createLogicalIds(): LogicalIds {
  let accounts = 0;
  let groups = 0;
  let entries = 0;
  let templates = 0;
  return {
    newAccountId: () => accountIdSchema.parse(logicalUuid(1, ++accounts)),
    newAccountGroupId: () => accountGroupIdSchema.parse(logicalUuid(2, ++groups)),
    newEntryId: () => entryIdSchema.parse(logicalUuid(3, ++entries)),
    newEntryTemplateId: () => entryTemplateIdSchema.parse(logicalUuid(4, ++templates)),
  };
}
