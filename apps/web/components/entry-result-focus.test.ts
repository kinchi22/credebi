import { type EntryId } from '@repo/contracts';
import { describe, expect, it } from 'vitest';
import { deletedResult, editedResult, focusAfterResult } from './entry-result-focus';

const OLD = 'old' as EntryId;

const NEW = 'new' as EntryId;

const BEFORE = ['d', 'c', 'b', 'a'];

describe('focusAfterResult', () => {
  it('leaves focus alone while the row of the Entry is still shown', () => {
    expect(focusAfterResult(BEFORE, BEFORE, { id: 'c' })).toBeUndefined();
  });

  it('goes to the replacement of an edited Entry, wherever it moved', () => {
    const after = ['e', 'd', 'b', 'a'];

    expect(focusAfterResult(BEFORE, after, { id: 'c', replacement: 'e' })).toEqual({ to: 'row', id: 'e' });
  });

  it('goes to the next row below when the replacement is not shown', () => {
    expect(focusAfterResult(BEFORE, ['d', 'b', 'a'], { id: 'c', replacement: 'e' })).toEqual({ to: 'row', id: 'b' });
  });

  it('goes to the next row below a deleted Entry', () => {
    expect(focusAfterResult(BEFORE, ['d', 'b', 'a'], { id: 'c' })).toEqual({ to: 'row', id: 'b' });
  });

  it('goes to the page heading when no row is shown', () => {
    expect(focusAfterResult(['a'], [], { id: 'a' })).toEqual({ to: 'heading' });
  });
});

describe('editedResult', () => {
  it('follows an edit to its replacement', () => {
    expect(editedResult(OLD, { outcome: 'saved', entryId: NEW })).toEqual({ id: OLD, replacement: NEW });
  });

  it('leaves nothing to follow when the edit changed nothing', () => {
    expect(editedResult(OLD, { outcome: 'saved', entryId: OLD })).toBeUndefined();
  });

  it('leaves nothing to follow when the edit was refused', () => {
    expect(editedResult(OLD, { outcome: 'rejected', code: 'INVALID_INPUT' })).toBeUndefined();
  });

  it('leaves nothing to follow when the answer names no Entry', () => {
    expect(editedResult(OLD, { outcome: 'saved' })).toBeUndefined();
  });
});

describe('deletedResult', () => {
  it('follows a deleted Entry', () => {
    expect(deletedResult(OLD, { outcome: 'deleted' })).toEqual({ id: OLD });
  });

  it('leaves nothing to follow when the delete was refused', () => {
    expect(deletedResult(OLD, { outcome: 'rejected', code: 'NOT_FOUND' })).toBeUndefined();
  });
});
