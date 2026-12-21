import { type ReactNode } from 'react';
import { ROW_ICON_BUTTON } from './control-classes';

export type RowIconButtonProps = {
  readonly held: boolean;
  readonly label: string;
  readonly describedBy?: string;
  readonly onPress: (opener: HTMLElement) => void;
  readonly children: ReactNode;
};

export function RowIconButton({ held, label, describedBy, onPress, children }: RowIconButtonProps): ReactNode {
  return (
    <button
      type="button"
      disabled={held}
      aria-label={label}
      aria-describedby={describedBy}
      onClick={(event) => {
        onPress(event.currentTarget);
      }}
      className={ROW_ICON_BUTTON}
    >
      {children}
    </button>
  );
}
