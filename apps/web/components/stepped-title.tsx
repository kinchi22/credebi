import { PANEL_TITLE } from '@repo/ui';
import { type ReactNode } from 'react';

export type SteppedTitleProps = {
  readonly id: string;
  readonly text: string;
  readonly children: ReactNode;
};

export function SteppedTitle({ id, text, children }: SteppedTitleProps): ReactNode {
  return (
    <div className="flex w-full items-center gap-2">
      <h2 id={id} className={PANEL_TITLE}>
        {text}
      </h2>
      {children}
    </div>
  );
}
