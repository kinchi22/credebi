import { type ReactNode } from 'react';
import { ROW_ICON_BUTTON } from './control-classes';

export type RowIconButtonProps = {
  readonly held: boolean;
  readonly label: string;
  readonly name?: string;
  readonly tabIndex?: -1 | undefined;
  readonly dimmed?: boolean;
  readonly onPress: (opener: HTMLElement) => void;
  readonly children: ReactNode;
};

export function RowIconButton({
  held,
  label,
  name,
  tabIndex,
  dimmed = false,
  onPress,
  children,
}: RowIconButtonProps): ReactNode {
  return (
    <button
      type="button"
      name={name}
      disabled={held}
      aria-label={label}
      tabIndex={tabIndex}
      onClick={(event) => {
        onPress(event.currentTarget);
      }}
      className={dimmed ? `${ROW_ICON_BUTTON} disabled:opacity-50` : ROW_ICON_BUTTON}
    >
      {children}
    </button>
  );
}
