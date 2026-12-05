import { describe, expect, it } from 'vitest';
import { findSpecCorrectionProblems, ownerApprovedHead, type Review } from './spec-correction.ts';

const decide = (overrides: Partial<Parameters<typeof findSpecCorrectionProblems>[0]>) =>
  findSpecCorrectionProblems({
    base: 'milestone/ledger',
    files: ['e2e/health.spec.ts'],
    specsLanded: true,
    ownerApprovedHead: false,
    ...overrides,
  });

describe('the Spec correction decision', () => {
  it("passes a milestone's first specs pull request", () => {
    expect(decide({ specsLanded: false })).toEqual([]);
  });

  it('fails a later e2e change without approval, naming each spec once in order', () => {
    expect(decide({ files: ['e2e/b.spec.ts', 'e2e/a.spec.ts', 'e2e/a.spec.ts'] })).toEqual([
      "a pull request that changes e2e/ after the specs of milestone/ledger have landed is a Spec correction, and needs the owner's approval of its current head.",
      '  spec: e2e/a.spec.ts',
      '  spec: e2e/b.spec.ts',
    ]);
  });

  it("passes the same change with the owner's approval of its head", () => {
    expect(decide({ ownerApprovedHead: true })).toEqual([]);
  });

  it('passes a pull request touching no e2e file', () => {
    expect(decide({ files: ['apps/web/app/page.tsx', 'e2e-helpers/wait.ts'] })).toEqual([]);
  });

  it('leaves a pull request into main out of scope', () => {
    expect(decide({ base: 'main' })).toEqual([]);
  });

  it('does not treat a branch that merely contains milestone as a milestone', () => {
    expect(decide({ base: 'feature/milestone/x' })).toEqual([]);
  });

  it('fails an empty file list as a broken query', () => {
    expect(decide({ files: [] })).toEqual([
      'no changed files were reported. A pull request changes at least one file, ' +
        'so this list is missing rather than empty.',
    ]);
  });

  it('fails an empty file list even into main', () => {
    expect(decide({ files: [], base: 'main' })).not.toEqual([]);
  });
});

describe('the owner approval of the head', () => {
  const review = (state: Review['state'], commit = 'new', user = 'owner'): Review => ({
    user,
    state,
    commit,
  });

  it('counts an approval of the current head', () => {
    expect(ownerApprovedHead([review('APPROVED')], 'owner', 'new')).toBe(true);
  });

  it('does not count an approval of an earlier head', () => {
    expect(ownerApprovedHead([review('APPROVED', 'old')], 'owner', 'new')).toBe(false);
  });

  it('does not count an approval by anyone but the owner', () => {
    expect(ownerApprovedHead([review('APPROVED', 'new', 'agent')], 'owner', 'new')).toBe(false);
  });

  it('does not count a head with no review', () => {
    expect(ownerApprovedHead([], 'owner', 'new')).toBe(false);
  });

  it('is withdrawn by a later change request or dismissal', () => {
    expect(ownerApprovedHead([review('APPROVED'), review('CHANGES_REQUESTED')], 'owner', 'new')).toBe(false);
    expect(ownerApprovedHead([review('APPROVED'), review('DISMISSED')], 'owner', 'new')).toBe(false);
  });

  it('is restored by a later approval', () => {
    expect(ownerApprovedHead([review('CHANGES_REQUESTED'), review('APPROVED')], 'owner', 'new')).toBe(true);
  });

  it('survives a later comment or pending review', () => {
    expect(ownerApprovedHead([review('APPROVED'), review('COMMENTED', 'x'), review('PENDING', 'x')], 'owner', 'new')).toBe(true);
  });
});
