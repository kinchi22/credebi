import { and, asc, count, eq, max, ne, sql } from 'drizzle-orm';
import {
  domainError,
  err,
  ok,
  placedInTemplates,
  repeatRuleSchema,
  sideSchema,
  type AccountId,
  type DomainError,
  type EntryTemplateId,
  type Err,
  type Money,
  type MoveEntryTemplateInput,
  type RepeatRule,
  type Result,
  type UserId,
} from '@repo/contracts';
import { createDatabase, schema } from '@repo/db';
import { unheldAccount, type PostgresExecutor } from '../../entries/adapters/postgres-entry-repository';
import { shownEntry } from '../../entries/adapters/shown-entry';
import { latestDayByTitle } from '../../entries/domain/title-match';
import { databaseFailure, FOREIGN_KEY_VIOLATION, UNIQUE_VIOLATION } from '../../auth/adapters/database-failure';
import { describeError } from '../../logging/domain/describe-error';
import { type Logger } from '../../logging/ports/logger';
import { type EntryTemplate, type EntryTemplateLine, type ListedEntryTemplate } from '../domain/entry-template';
import { type EntryTemplateRepository } from '../ports/entry-template-repository';

export type PostgresEntryTemplateRepository = EntryTemplateRepository & {
  readonly close: () => Promise<void>;
};

type Placed = 'added' | 'full' | 'unheld';

const lineRows = (userId: UserId, template: EntryTemplate) =>
  template.lines.map((line, index) => ({
    templateId: template.id,
    lineNumber: index,
    userId,
    side: line.side,
    amount: line.amount,
    accountId: line.account,
  }));

const repeatColumns = (repeat: RepeatRule | null) => ({
  repeatEvery: repeat?.every ?? null,
  repeatFirstDay: repeat?.firstDay ?? null,
  repeatMonthEnd: repeat?.monthEnd ?? null,
  repeatWeekend: repeat?.weekend ?? null,
});

const unheld = (): Err<DomainError> =>
  err(domainError('INVALID_INPUT', "A line names an Account that is not in the User's chart of accounts."));

function writeFailure(
  logger: Logger,
  event: string,
  error: unknown,
  template: EntryTemplate,
): Err<DomainError> {
  const { code } = describeError(error);
  if (code === UNIQUE_VIOLATION) {
    return err(domainError('NAME_TAKEN', `Another frequent entry is titled "${template.title}".`));
  }
  if (code === FOREIGN_KEY_VIOLATION) {
    return unheld();
  }
  return databaseFailure(logger, event, error, 'The frequent entry could not be saved.');
}

const lockUser = async (transaction: PostgresExecutor, userId: UserId): Promise<void> => {
  await transaction
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(eq(schema.users.id, userId))
    .for('no key update');
};

const holdsEveryAccount = async (
  transaction: PostgresExecutor,
  userId: UserId,
  template: EntryTemplate,
): Promise<boolean> =>
  (await unheldAccount(
    transaction,
    userId,
    template.lines.flatMap((line) => (line.account === null ? [] : [line.account])),
  )) === undefined;

const latestDaysOfTitles = (database: PostgresExecutor, userId: UserId) =>
  database
    .select({ title: schema.entries.title, day: max(schema.entries.entryDate) })
    .from(schema.entries)
    .where(and(eq(schema.entries.userId, userId), ne(schema.entries.title, ''), shownEntry()))
    .groupBy(schema.entries.title);

const gone = (): DomainError => domainError('NOT_FOUND', 'The frequent entry is no longer here.');

export function createPostgresEntryTemplateRepository(
  connectionString: string,
  logger: Logger,
): PostgresEntryTemplateRepository {
  const { database, close } = createDatabase(connectionString);
  return { ...postgresEntryTemplatesOn(database, logger), close };
}

export function postgresEntryTemplatesOn(
  database: PostgresExecutor,
  logger: Logger,
): EntryTemplateRepository {
  return {
    list: async (userId: UserId): Promise<Result<readonly ListedEntryTemplate[], DomainError>> => {
      let rows;
      let titled: Awaited<ReturnType<typeof latestDaysOfTitles>> = [];
      try {
        rows = await database
          .select({
            id: schema.entryTemplates.id,
            title: schema.entryTemplates.title,
            memo: schema.entryTemplates.memo,
            repeatEvery: schema.entryTemplates.repeatEvery,
            repeatFirstDay: schema.entryTemplates.repeatFirstDay,
            repeatMonthEnd: schema.entryTemplates.repeatMonthEnd,
            repeatWeekend: schema.entryTemplates.repeatWeekend,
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
        if (rows.some((row) => row.repeatEvery !== null)) {
          titled = await latestDaysOfTitles(database, userId);
        }
      } catch (error) {
        return databaseFailure(
          logger,
          'entry_templates.read_failed',
          error,
          'The frequent entries could not be read.',
        );
      }

      const latestDayOf = latestDayByTitle(
        titled.flatMap(({ title, day }) => (day === null ? [] : [{ title, day }])),
      );
      const templates: ListedEntryTemplate[] = [];
      for (const row of rows) {
        const side = sideSchema.safeParse(row.side);
        if (!side.success) {
          logger.error(
            { event: 'entry_templates.stored_line_invalid', entryTemplateId: row.id },
            'A stored frequent entry line has no valid Side, so the frequent entries were not read.',
          );
          return err(domainError('DEPENDENCY_UNAVAILABLE', 'A stored frequent entry line has no valid Side.'));
        }
        const repeat = repeatRuleSchema.nullable().safeParse(
          row.repeatEvery === null
            ? null
            : {
                every: row.repeatEvery,
                firstDay: row.repeatFirstDay,
                monthEnd: row.repeatMonthEnd,
                weekend: row.repeatWeekend,
              },
        );
        if (!repeat.success) {
          logger.error(
            { event: 'entry_templates.stored_repeat_invalid', entryTemplateId: row.id },
            'A stored frequent entry has no valid repeat, so the frequent entries were not read.',
          );
          return err(domainError('DEPENDENCY_UNAVAILABLE', 'A stored frequent entry has no valid repeat.'));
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
          templates.push({
            id: row.id as EntryTemplateId,
            title: row.title,
            memo: row.memo,
            lines: [line],
            repeat: repeat.data,
            latestEntryDay: repeat.data === null ? null : latestDayOf(row.title),
          });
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
          await lockUser(transaction, userId);
          const [held] = await transaction
            .select({ total: count(), last: max(schema.entryTemplates.position) })
            .from(schema.entryTemplates)
            .where(eq(schema.entryTemplates.userId, userId));
          if ((held?.total ?? 0) >= limit) {
            return 'full';
          }
          if (!(await holdsEveryAccount(transaction, userId, template))) {
            return 'unheld';
          }
          await transaction.insert(schema.entryTemplates).values({
            id: template.id,
            userId,
            title: template.title,
            memo: template.memo,
            position: (held?.last ?? -1) + 1,
            ...repeatColumns(template.repeat),
          });
          await transaction.insert(schema.entryTemplateLines).values(lineRows(userId, template));
          return 'added';
        });
      } catch (error) {
        return writeFailure(logger, 'entry_templates.add_failed', error, template);
      }
      if (placed === 'unheld') {
        return unheld();
      }
      return placed === 'full'
        ? err(domainError('LIMIT_REACHED', `At most ${String(limit)} frequent entries can be kept.`))
        : ok(undefined);
    },

    replace: async (userId: UserId, template: EntryTemplate): Promise<Result<void, DomainError>> => {
      let found: boolean | 'unheld';
      try {
        found = await database.transaction(async (transaction): Promise<boolean | 'unheld'> => {
          const [held] = await transaction
            .select({ id: schema.entryTemplates.id })
            .from(schema.entryTemplates)
            .where(and(eq(schema.entryTemplates.id, template.id), eq(schema.entryTemplates.userId, userId)))
            .for('no key update');
          if (held === undefined) {
            return false;
          }
          if (!(await holdsEveryAccount(transaction, userId, template))) {
            return 'unheld';
          }
          await transaction
            .update(schema.entryTemplates)
            .set({ title: template.title, memo: template.memo, ...repeatColumns(template.repeat) })
            .where(eq(schema.entryTemplates.id, template.id));
          await transaction
            .delete(schema.entryTemplateLines)
            .where(eq(schema.entryTemplateLines.templateId, template.id));
          await transaction.insert(schema.entryTemplateLines).values(lineRows(userId, template));
          return true;
        });
      } catch (error) {
        return writeFailure(logger, 'entry_templates.replace_failed', error, template);
      }
      if (found === 'unheld') {
        return unheld();
      }
      return found ? ok(undefined) : err(gone());
    },

    move: async (userId: UserId, input: MoveEntryTemplateInput): Promise<Result<void, DomainError>> => {
      let found: boolean;
      try {
        found = await database.transaction(async (transaction): Promise<boolean> => {
          await lockUser(transaction, userId);
          const held = await transaction
            .select({ id: schema.entryTemplates.id })
            .from(schema.entryTemplates)
            .where(eq(schema.entryTemplates.userId, userId))
            .orderBy(asc(schema.entryTemplates.position), asc(schema.entryTemplates.id));
          const placed = placedInTemplates(
            held.map(({ id }) => ({ id: id as EntryTemplateId })),
            input,
          );
          if (placed === undefined) {
            return false;
          }
          const places = sql.join(
            placed.map(({ id }, position) => sql`(${id}::uuid, ${position}::int)`),
            sql`, `,
          );
          await transaction.execute(
            sql`update entry_templates set position = placed.position
                from (values ${places}) as placed(id, position)
                where entry_templates.id = placed.id`,
          );
          return true;
        });
      } catch (error) {
        return databaseFailure(
          logger,
          'entry_templates.move_failed',
          error,
          'The frequent entry could not be moved.',
        );
      }
      return found ? ok(undefined) : err(gone());
    },

    remove: async (userId: UserId, id: EntryTemplateId): Promise<Result<void, DomainError>> => {
      let removed;
      try {
        removed = await database
          .delete(schema.entryTemplates)
          .where(and(eq(schema.entryTemplates.id, id), eq(schema.entryTemplates.userId, userId)))
          .returning({ id: schema.entryTemplates.id });
      } catch (error) {
        return databaseFailure(
          logger,
          'entry_templates.remove_failed',
          error,
          'The frequent entry could not be deleted.',
        );
      }
      return removed.length === 0 ? err(gone()) : ok(undefined);
    },

    clearAccount: async (userId: UserId, account: AccountId): Promise<Result<void, DomainError>> => {
      try {
        await database
          .update(schema.entryTemplateLines)
          .set({ accountId: null })
          .where(
            and(eq(schema.entryTemplateLines.accountId, account), eq(schema.entryTemplateLines.userId, userId)),
          );
      } catch (error) {
        return databaseFailure(
          logger,
          'entry_templates.clear_account_failed',
          error,
          'The frequent entries could not be cleared of the Account.',
        );
      }
      return ok(undefined);
    },
  };
}
