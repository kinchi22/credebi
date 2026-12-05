import { isMilestone, NO_FILES_PROBLEM, SPEC_ROOT } from './check-pr-isolation.ts';

export type SpecCorrectionFacts = {
  readonly base: string;
  readonly files: readonly string[];
  readonly specsLanded: boolean;
  readonly ownerApprovedHead: boolean;
};

export type Review = {
  readonly user: string;
  readonly state: 'APPROVED' | 'CHANGES_REQUESTED' | 'COMMENTED' | 'DISMISSED' | 'PENDING';
  readonly commit: string;
};

export function ownerApprovedHead(
  reviews: readonly Review[],
  owner: string,
  head: string,
): boolean {
  const decisive = reviews.filter(
    (review) =>
      review.user === owner && review.state !== 'COMMENTED' && review.state !== 'PENDING',
  );
  const last = decisive[decisive.length - 1];
  return last !== undefined && last.state === 'APPROVED' && last.commit === head;
}

export function findSpecCorrectionProblems(pr: SpecCorrectionFacts): readonly string[] {
  if (pr.files.length === 0) {
    return [NO_FILES_PROBLEM];
  }

  if (!isMilestone(pr.base)) return [];

  const specs = [...new Set(pr.files.filter((file) => file.startsWith(SPEC_ROOT)))].sort();
  if (specs.length === 0 || !pr.specsLanded || pr.ownerApprovedHead) return [];

  return [
    `a pull request that changes ${SPEC_ROOT} after the specs of ${pr.base} have landed is a Spec correction, and needs the owner's approval of its current head.`,
    ...specs.map((file) => `  spec: ${file}`),
  ];
}
