'use client';

import { useTranslations } from 'next-intl';
import { EllipsisIcon } from '@repo/ui';
import { type ReactNode } from 'react';
import { ActionMenu, type ActionMenuProps } from './action-menu';
import { ROW_ICON_BUTTON } from './control-classes';

const WRAPPER = 'contents';

export type RowActionMenuProps<Id extends string> = Pick<
  ActionMenuProps<Id>,
  'items' | 'onChoose' | 'disabled' | 'describedBy'
> & { readonly inTopLayer?: boolean };

export function RowActionMenu<Id extends string>({
  inTopLayer = false,
  ...menu
}: RowActionMenuProps<Id>): ReactNode {
  const label = useTranslations('entryList')('actions');
  return (
    <ActionMenu
      {...menu}
      start={0}
      menuLabel={label}
      triggerLabel={label}
      triggerClassName={ROW_ICON_BUTTON}
      wrapperClassName={WRAPPER}
      placement={{ edge: 'right', inTopLayer }}
    >
      <EllipsisIcon />
    </ActionMenu>
  );
}
