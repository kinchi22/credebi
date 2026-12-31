import { languageSchema, type Language } from '@repo/contracts';
import { createTranslator, IntlErrorCode } from 'next-intl';
import { describe, expect, it } from 'vitest';
import { CATALOGUES } from './catalogues';

const TRANSLATIONS = languageSchema.exclude(['en']).options;

const NAMES_AND_FORMATS = [
  'app.name',
  'app.titleTemplate',
  'language.names.en',
  'language.names.ko',
  'language.names.ja',
  'connectionsSection.mcpUrl',
  'connectionsSection.clients.claude',
  'connectionsSection.clients.chatgpt',
  'accountsSection.endedPeriod',
  'datePresets.yearsRange',
];

const INTENDED_ENGLISH: Readonly<Record<Exclude<Language, 'en'>, readonly string[]>> = {
  ko: [
    ...NAMES_AND_FORMATS,
    'entrySearch.accountOption',
    'budget.unbudgeted.list',
    'accountSheet.typeDirection',
    'entryList.line',
    'entryLine.name',
  ],
  ja: NAMES_AND_FORMATS,
};

const PLURAL_NOT_NEEDED = ['editEntries.fields.title.empty', 'editEntries.fields.memo.empty'];

function messagesOf(node: object, path: string[] = []): [string, string][] {
  return Object.entries(node).flatMap(([name, value]: [string, string | object]) =>
    typeof value === 'string'
      ? [[[...path, name].join('.'), value]]
      : messagesOf(value, [...path, name]),
  );
}

type Frame = { argument?: string; plural?: string | undefined; branch?: string };

function variablesOf(message: string) {
  const tokens = message.replace(/''|'[{}<>#|][^']*'/g, '').split(/([{}])/);
  const open: Frame[] = [{}];
  const all = new Set<string>();
  const branches = new Map<string, Set<string>>();
  const use = (name: string) => {
    all.add(name);
    for (const { branch } of open) if (branch !== undefined) branches.get(branch)?.add(name);
  };
  tokens.forEach((token, index) => {
    const top = open.at(-1);
    if (token === '}') open.pop();
    else if (token === '{' && top?.argument === undefined) open.push({ argument: '' });
    else if (token === '{') {
      const selector = tokens[index - 1]?.trim().split(/\s+/).at(-1);
      const branch = [top?.argument, selector].join(':');
      branches.set(branch, branches.get(branch) ?? new Set());
      open.push({ branch });
    } else if (top?.argument === undefined) {
      for (const tag of token.match(/<\w+>/g) ?? []) use(tag);
      const plural = open.findLast((frame) => frame.plural !== undefined)?.plural;
      if (plural !== undefined && token.includes('#')) use(plural);
    } else if (tokens[index - 1] === '{') {
      const [name = '', type] = token.split(',').map((part) => part.trim());
      use(name);
      Object.assign(top, { argument: name, plural: type === 'plural' ? name : undefined });
    }
  });
  return { all, branches };
}

const listed = (names: Iterable<string>) => `[${[...names].sort().join(' ')}]`;

function differences(source: string, message: string) {
  const english = variablesOf(source);
  const translated = variablesOf(message);
  const dropped = [...english.all].filter((name) => !translated.all.has(name));
  const added = [...translated.all].filter((name) => !english.all.has(name));
  const inBranches = [...english.branches].flatMap(([branch, names]) => {
    const actual = translated.branches.get(branch);
    return actual === undefined || listed(actual) === listed(names)
      ? []
      : [`has ${listed(actual)} in ${branch}, not ${listed(names)}`];
  });
  return { dropped, added, inBranches };
}

function parses(language: Language, message: string): boolean {
  let valid = true;
  const translate = createTranslator({
    locale: language,
    messages: { message },
    onError: (error) => {
      valid &&= error.code !== IntlErrorCode.INVALID_MESSAGE;
    },
  });
  translate('message');
  return valid;
}

const english = new Map(messagesOf(CATALOGUES.en));

describe('the catalogues', () => {
  it('read variables, tags and # from each branch of a nested message', () => {
    const { all, branches } = variablesOf(
      "<b>{a}</b> '{quoted}' {n, plural, =0 {none} other {# of {m, select, x {{c}} other {#}}}}",
    );

    expect(listed(all)).toBe('[<b> a c m n]');
    expect(Object.fromEntries([...branches].map(([name, used]) => [name, listed(used)]))).toEqual({
      'n:=0': '[]',
      'n:other': '[c m n]',
      'm:x': '[c]',
      'm:other': '[n]',
    });
  });

  it.each(['en', ...TRANSLATIONS] as const)('write every message in %s as valid ICU', (language) => {
    const invalid = messagesOf(CATALOGUES[language])
      .filter(([, message]) => !parses(language, message))
      .map(([key]) => `${language}: ${key}`);

    expect(invalid).toEqual([]);
  });

  it.each(TRANSLATIONS)('use the variables of English in every message in %s', (language) => {
    const translated = messagesOf(CATALOGUES[language]);
    const differing = translated.flatMap(([key, message]) => {
      const { dropped, added, inBranches } = differences(english.get(key) ?? '', message);
      const needed = PLURAL_NOT_NEEDED.includes(key) ? [] : dropped;
      return [
        ...needed.map((name) => `drops ${name}`),
        ...added.map((name) => `adds ${name}`),
        ...inBranches,
      ].map((difference) => `${language}: ${key} ${difference}`);
    });
    const messages = new Map(translated);
    const stale = PLURAL_NOT_NEEDED.filter(
      (key) => differences(english.get(key) ?? '', messages.get(key) ?? '').dropped.length === 0,
    ).map((key) => `${language}: ${key} is listed but drops nothing`);

    expect([...differing, ...stale]).toEqual([]);
  });

  it.each(TRANSLATIONS)('leave only the intended messages in English in %s', (language) => {
    const same = messagesOf(CATALOGUES[language])
      .filter(([key, message]) => message === english.get(key))
      .map(([key]) => key);
    const intended = INTENDED_ENGLISH[language];
    const untranslated = same
      .filter((key) => !intended.includes(key))
      .map((key) => `${language}: ${key} is still in English`);
    const stale = intended
      .filter((key) => !same.includes(key))
      .map((key) => `${language}: ${key} is listed but differs from English`);

    expect([...untranslated, ...stale]).toEqual([]);
  });
});
