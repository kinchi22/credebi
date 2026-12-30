import {
  ASSISTANT_LIMITS,
  domainError,
  err,
  modelComponentSchema,
  ok,
  screenWords,
  type AccountId,
  type DomainError,
  type ModelComponent,
  type Result,
  type ScreenComponent,
} from '@repo/contracts';
import { type Account } from '../../accounts/domain/account';

const ROOT = 'root';

const refused = (reason: string) => err(domainError('INVALID_INPUT', `The screen was not shown: ${reason}`));

const tooLarge = (reason: string) => err(domainError('LIMIT_REACHED', reason));

function parsed(components: readonly unknown[]): Result<readonly ModelComponent[], DomainError> {
  const read: ModelComponent[] = [];
  for (const [index, component] of components.entries()) {
    const result = modelComponentSchema.safeParse(component);
    if (!result.success) {
      const faults = result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
      return refused(`component ${String(index + 1)} is not in the catalog. ${faults.join('; ')}`);
    }
    read.push(result.data);
  }
  return ok(read);
}

function arranged(components: readonly ModelComponent[]): Result<void, DomainError> {
  const byId = new Map(components.map((component) => [component.id, component]));
  if (byId.size !== components.length) {
    return refused('an id is repeated.');
  }
  const placed = new Set<string>();
  const place = (id: string, above: ReadonlySet<string>): Result<void, DomainError> => {
    if (above.has(id)) {
      return refused(`"${id}" is inside itself, a cycle.`);
    }
    if (placed.has(id)) {
      return refused(`"${id}" is a child more than once.`);
    }
    const component = byId.get(id);
    if (component === undefined) {
      return refused(`no component has the id "${id}".`);
    }
    placed.add(id);
    const within = new Set([...above, id]);
    for (const child of component.component === 'Stack' ? component.children : []) {
      const result = place(child, within);
      if (!result.ok) {
        return result;
      }
    }
    return ok(undefined);
  };
  const fromRoot = place(ROOT, new Set());
  if (!fromRoot.ok) {
    return fromRoot;
  }
  const lost = components.find((component) => !placed.has(component.id));
  return lost === undefined ? ok(undefined) : refused(`"${lost.id}" is not reached from "${ROOT}".`);
}

function drawn(
  component: ModelComponent,
  accountOf: ReadonlyMap<string, AccountId>,
  names: ReadonlyMap<AccountId, string>,
): Result<ScreenComponent, DomainError> {
  if (component.component !== 'AccountChoice') {
    return ok(component);
  }
  if (component.value['@path'] !== component.onChoose.event.context.account['@path']) {
    return refused(`the action of "${component.id}" is not bound to its choice.`);
  }
  if (new Set(component.options).size !== component.options.length) {
    return refused(`"${component.id}" offers an Account twice.`);
  }
  const options: { account: AccountId; accountName: string }[] = [];
  for (const alias of component.options) {
    const account = accountOf.get(alias);
    const accountName = account === undefined ? undefined : names.get(account);
    if (account === undefined || accountName === undefined) {
      return refused(`no Account has the alias "${alias}".`);
    }
    options.push({ account, accountName });
  }
  return ok({ ...component, options });
}

export function generatedScreenOf(
  components: readonly unknown[],
  accountOf: ReadonlyMap<string, AccountId>,
  accounts: readonly Account[],
): Result<readonly ScreenComponent[], DomainError> {
  if (components.length > ASSISTANT_LIMITS.components) {
    return tooLarge(`A screen holds at most ${String(ASSISTANT_LIMITS.components)} components.`);
  }
  const read = parsed(components);
  if (!read.ok) {
    return read;
  }
  const tree = arranged(read.value);
  if (!tree.ok) {
    return tree;
  }
  const names = new Map(accounts.map((account) => [account.id, account.name]));
  const screen: ScreenComponent[] = [];
  for (const component of read.value) {
    const result = drawn(component, accountOf, names);
    if (!result.ok) {
      return result;
    }
    screen.push(result.value);
  }
  return screenWords(screen).length > ASSISTANT_LIMITS.text
    ? tooLarge(`A screen holds at most ${String(ASSISTANT_LIMITS.text)} characters.`)
    : ok(screen);
}
