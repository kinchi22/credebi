'use client';

import { typeClasses } from '@repo/ui/type-classes';
import { createContext, useContext, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

const TitleActions = createContext<HTMLElement | null>(null);

type AssistantFrameProps = {
  readonly title: string;
  readonly children: ReactNode;
};

export function AssistantFrame({ title, children }: AssistantFrameProps): ReactNode {
  const [actions, setActions] = useState<HTMLElement | null>(null);

  return (
    <TitleActions value={actions}>
      <div data-fills-viewport className="flex flex-1 flex-col gap-4">
        <div className="mb-1 flex items-start justify-between gap-3 wide:mb-2">
          <h1 className={`${typeClasses.h1} min-w-0`}>{title}</h1>
          <div ref={setActions} className="-mr-2 flex h-7.5 shrink-0 items-center" />
        </div>
        {children}
      </div>
    </TitleActions>
  );
}

export function TitleAction({ children }: { readonly children: ReactNode }): ReactNode {
  const actions = useContext(TitleActions);
  return actions === null ? null : createPortal(children, actions);
}
