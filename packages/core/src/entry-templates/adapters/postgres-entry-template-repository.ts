import { asc, count, eq, max } from 'drizzle-orm';
import {
  domainError,
  err,
  ok,
  sideSchema,
  type AccountId,
  type DomainError,
  type EntryTemplateId,
  type Money,
  type Result,
  type UserId,
} from '@repo/contracts';
import { createDatabase, schema } from '@repo/db';
import { databaseFailure, UNIQUE_VIOLATION } from '../../auth/adapters/database-failure';
import { describeError } from '../../logging/domain/describe-error';
import { type Logger } from '../../logging/ports/logger';
import { type EntryTemplate, type EntryTemplateLine } from '../domain/entry-template';
import { type EntryTemplateRepository } from '../ports/entry-template-repository';

export type PostgresEntryTemplateRepository = EntryTemplateRepository & {
  readonly close: () => Promise<void>;
};

const FOREIGN_KEY_VIOLATION = '23503';

type Placed = 'added' | 'full';

export function createPostgresEntryTemplateRepository(
  connectionString: string,
  logger: Logger,
): PostgresEntryTemplateRepository {
  const { database, close } = createDatabase(connectionString);

  return {
    list: async (userId: UserId): Promise<Result<readonly EntryTemplate[], DomainError>> => {
      let rows;
      try {
        rows = await database
          .select({
            id: schema.entryTemplates.id,
            title: schema.entryTemplates.title,
            memo: schema.entryTemplates.memo,
            side: schema.entryTemplateLines.side,
            amount: schema.entryTemplateLines.amount,
            accountId: schema.entryTemplateLines.accountId,
          })
          .from(schema.entryTemplates)
          .innerJoin(
            schema.entryTemplateLines,
            eq(schema.entryTemplateLines.templateId, schema.entryTemplates.id),
          )
          .where(eq(schema.entryTemplates.userId, userId))
          .orderBy(
            asc(schema.entryTemplates.position),
            asc(schema.entryTemplates.id),
            asc(schema.entryTemplateLines.lineNumber),
          );
      } catch (error) {
        return databaseFailure(
          logger,
          'entry_templates.read_failed',
          error,
          'The frequent entries could not be read.',
        );
      }

      const templates: EntryTemplate[] = [];
      for (const row of rows) {
        const side = sideSchema.safeParse(row.side);
        if (!side.success) {
          logger.error(
            { event: 'entry_templates.stored_line_invalid', entryTemplateId: row.id },
            'A stored frequent entry line has no valid Side, so the frequent entries were not read.',
          );
          return err(domainError('DEPENDENCY_UNAVAILABLE', 'A stored frequent entry line has no valid Side.'));
        }
        const line: EntryTemplateLine = {
          account: row.accountId as AccountId | null,
          side: side.data,
          amount: row.amount as Money | null,
        };
        const last = templates.at(-1);
        if (last?.id === row.id) {
          templates[templates.length - 1] = { ...last, lines: [...last.lines, line] };
        } else {
          templates.push({ id: row.id as EntryTemplateId, title: row.title, memo: row.memo, lines: [line] });
        }
      }
      return ok(templates);
    },

    add: async (
      userId: UserId,
      template: EntryTemplate,
      limit: number,
    ): Promise<Result<void, DomainError>> => {
      let placed: Placed;
      try {
        placed = await database.transaction(async (transaction): Promise<Placed> => {
          await transaction
            .select({ id: schema.users.id })
            .from(schema.users)
            .where(eq(schema.users.id, userId))
            .for('update');
          const [held] = await transaction
            .select({ total: count(), last: max(schema.entryTemplates.position) })
            .from(schema.entryTemplates)
            .where(eq(schema.entryTemplates.userId, userId));
          if ((held?.total ?? 0) >= limit) {
            return 'full';
          }
          await transaction.insert(schema.entryTemplates).values({
            id: template.id,
            userId,
            title: template.title,
            memo: template.memo,
            position: (held?.last ?? -1) + 1,
          });
          await transaction.insert(schema.entryTemplateLines).values(
            template.lines.map((line, index) => ({
              templateId: template.id,
              lineNumber: index,
              userId,
              side: line.side,
              amount: line.amount,
              accountId: line.account,
            })),
          );
          return 'added';
        });
      } catch (error) {
        const { code } = describeError(error);
        if (code === UNIQUE_VIOLATION) {
          return err(domainError('NAME_TAKEN', `Another frequent entry is titled "${template.title}".`));
        }
        if (code === FOREIGN_KEY_VIOLATION) {
          return err(
            domainError('INVALID_INPUT', "A line names an Account that is not in the User's chart of accounts."),
          );
        }
        return databaseFailure(
          logger,
          'entry_templates.add_failed',
          error,
          'The frequent entry could not be saved.',
        );
      }
      return placed === 'full'
        ? err(domainError('LIMIT_REACHED', `At most ${String(limit)} frequent entries can be kept.`))
        : ok(undefined);
    },

    close,
  };
}
