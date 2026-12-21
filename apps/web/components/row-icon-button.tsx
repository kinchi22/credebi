import { type ReactNode } from 'react';
import { ROW_ICON_BUTTON } from './control-classes';

export type RowIconButtonProps = {
  readonly held: boolean;
  readonly label: string;
  readonly onPress: (opener: HTMLElement) => void;
  readonly children: ReactNode;
};

export function RowIconButton({ held, label, onPress, children }: RowIconButtonProps): ReactNode {
  return (
    <button
      type="button"
      disabled={held}
      aria-label={label}
      onClick={(event) => {
        onPress(event.currentTarget);
      }}
      className={ROW_ICON_BUTTON}
    >
      {children}
    </button>
  );
}
