import { describe, expect, it } from 'vitest';
import { panelIdOf, tabIdOf } from './sheet-tab-ids';

describe('sheet tab ids', () => {
  it('gives every tab an id of its own under one base', () => {
    const tabs = ['year', 'quarter', 'month', 'relative'];
    const ids = tabs.flatMap((tab) => [tabIdOf('base', tab), panelIdOf('base', tab)]);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('gives different bases different ids for the same tab', () => {
    expect(tabIdOf('one', 'debit')).not.toBe(tabIdOf('two', 'debit'));
    expect(panelIdOf('one', 'debit')).not.toBe(panelIdOf('two', 'debit'));
  });

  it('keeps a tab id and its panel id apart', () => {
    expect(tabIdOf('base', 'debit')).not.toBe(panelIdOf('base', 'debit'));
  });
});
