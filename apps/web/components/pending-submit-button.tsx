'use client';

import { type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import { PRIMARY_SUBMIT_BUTTON } from './control-classes';
import { PendingLabel } from './pending-label';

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
        <PendingLabel label={label} pending={pending} />
      </button>
      <span role="status" className="sr-only">
        {pending ? pendingLabel : ''}
      </span>
    </>
  );
}
