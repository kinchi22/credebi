import { type Language } from '@repo/contracts';
import { createTranslator, IntlErrorCode } from 'next-intl';
import { describe, expect, it } from 'vitest';
import { CATALOGUES } from './catalogues';

const TRANSLATIONS = ['ko', 'ja'] as const;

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

const INTENDED_ENGLISH: Readonly<Record<(typeof TRANSLATIONS)[number], readonly string[]>> = {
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

const WORD_ONLY_PLURAL =
  /\{\s*\w+,\s*plural,(?:\s*(?:zero|one|two|few|many|other)\s*\{[^{}#]*\})+\s*\}/g;

function messagesOf(node: object, path: string[] = []): [string, string][] {
  return Object.entries(node).flatMap(([name, value]: [string, string | object]) =>
    typeof value === 'string'
      ? [[[...path, name].join('.'), value]]
      : messagesOf(value, [...path, name]),
  );
}

function variablesOf(message: string): string[] {
  const tokens = message.replace(/''|'[{}<>#|][^']*'/g, '').split(/([{}])/);
  const open: ('text' | 'argument')[] = ['text'];
  const names = tokens.flatMap((token, index) => {
    if (token === '{') open.push(open.at(-1) === 'text' ? 'argument' : 'text');
    else if (token === '}') open.pop();
    else if (open.at(-1) === 'text') return token.match(/<\w+>/g) ?? [];
    else if (tokens[index - 1] === '{') return [token.split(',', 1).join('').trim()];
    return [];
  });
  return [...new Set(names)].sort();
}

function missingFrom(message: string, other: string): string[] {
  const used = variablesOf(other);
  return variablesOf(message.replace(WORD_ONLY_PLURAL, '')).filter((name) => !used.includes(name));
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
  it.each(['en', ...TRANSLATIONS] as const)('write every message in %s as valid ICU', (language) => {
    const invalid = messagesOf(CATALOGUES[language])
      .filter(([, message]) => !parses(language, message))
      .map(([key]) => `${language}: ${key}`);

    expect(invalid).toEqual([]);
  });

  it.each(TRANSLATIONS)('use the variables of English in every message in %s', (language) => {
    const differing = messagesOf(CATALOGUES[language]).flatMap(([key, message]) => {
      const source = english.get(key) ?? '';
      const dropped = missingFrom(source, message).map((name) => `${language}: ${key} drops ${name}`);
      const added = missingFrom(message, source).map((name) => `${language}: ${key} adds ${name}`);
      return [...dropped, ...added];
    });

    expect(differing).toEqual([]);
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
