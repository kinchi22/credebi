import { type Language } from '@repo/contracts';
import { type Account } from '@repo/core/accounts';
import { type Book } from './edge-book';
import { type EdgePart, type Expectation } from './edge-catalog';
import { type EdgeTextKey } from './vocabulary-types';

export type Common = {
  readonly wallet: Account;
  readonly income: Account;
  readonly spending: Account;
};

export type OwnScope = {
  readonly book: Book;
  readonly text: (key: EdgeTextKey) => string;
  readonly referenceDate: string;
  readonly language: Language;
};

export type SharedScope = OwnScope & { readonly common: Common };

export type SharedCase = {
  readonly id: string;
  readonly purpose: string;
  readonly build: (scope: SharedScope) => readonly Expectation[];
};

export type OwnCase = {
  readonly id: string;
  readonly purpose: string;
  readonly part: EdgePart;
  readonly build: (scope: OwnScope) => readonly Expectation[];
};
