'use client';

import { LoaderIcon } from '@repo/ui';
import { type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import { PRIMARY_SUBMIT_BUTTON } from './control-classes';

export type PendingSubmitButtonProps = {
  readonly label: string;
  readonly pendingLabel: string;
};

export function PendingSubmitButton({ label, pendingLabel }: PendingSubmitButtonProps): ReactNode {
  const { pending } = useFormStatus();

  return (
    <>
      <button
        type="submit"
        disabled={pending}
        aria-label={pending ? pendingLabel : undefined}
        className={PRIMARY_SUBMIT_BUTTON}
      >
        <span className={pending ? 'invisible' : undefined}>{label}</span>
        {pending ? (
          <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center">
            <span className="[&_path]:origin-center [&_path]:animate-spin [&_path]:motion-reduce:animate-none">
              <LoaderIcon />
            </span>
          </span>
        ) : null}
      </button>
      <span role="status" className="sr-only">
        {pending ? pendingLabel : ''}
      </span>
    </>
  );
}
