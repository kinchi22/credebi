import { describe, expect, it } from 'vitest';
import { unsavedInput } from './unsaved-input';

const fieldsOf = (entries: Record<string, string>): FormData => {
  const fields = new FormData();
  for (const [name, value] of Object.entries(entries)) {
    fields.append(name, value);
  }
  return fields;
};

describe('unsavedInput', () => {
  it('is the same for the same fields and digits', () => {
    expect(unsavedInput(fieldsOf({ memo: 'a' }), ['2026'])).toBe(
      unsavedInput(fieldsOf({ memo: 'a' }), ['2026']),
    );
  });

  it('differs when a field differs', () => {
    expect(unsavedInput(fieldsOf({ memo: 'a' }), [])).not.toBe(unsavedInput(fieldsOf({ memo: 'b' }), []));
  });

  it('differs when only the typed digits differ', () => {
    const fields = fieldsOf({ entryDate: '2026-12-01' });
    expect(unsavedInput(fields, ['2026'])).not.toBe(unsavedInput(fields, ['20261']));
  });

  it('differs when a field is added', () => {
    expect(unsavedInput(fieldsOf({}), [])).not.toBe(unsavedInput(fieldsOf({ memo: 'a' }), []));
  });
});
