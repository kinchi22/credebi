import { LoaderIcon } from '@repo/ui';
import { type ReactNode } from 'react';

export type PendingLabelProps = {
  readonly label: string;
  readonly pending: boolean;
};

export function PendingLabel({ label, pending }: PendingLabelProps): ReactNode {
  return (
    <>
      <span className={pending ? 'invisible' : undefined}>{label}</span>
      {pending ? (
        <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center">
          <span className="[&_path]:origin-center [&_path]:animate-spin [&_path]:motion-reduce:animate-none">
            <LoaderIcon />
          </span>
        </span>
      ) : null}
    </>
  );
}
