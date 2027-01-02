'use client';

import { createContext, useContext, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { PAGE_HEADING } from './text-classes';

const TitleActionSlot = createContext<HTMLElement | null>(null);

type AssistantFrameProps = {
  readonly title: string;
  readonly children: ReactNode;
};

export function AssistantFrame({ title, children }: AssistantFrameProps): ReactNode {
  const [actions, setActions] = useState<HTMLElement | null>(null);

  return (
    <TitleActionSlot value={actions}>
      <div data-fills-viewport className="flex flex-1 flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <h1 className={`${PAGE_HEADING} min-w-0`}>{title}</h1>
          <div ref={setActions} className="-mr-2 flex h-7.5 shrink-0 items-center" />
        </div>
        {children}
      </div>
    </TitleActionSlot>
  );
}

export function TitleAction({ children }: { readonly children: ReactNode }): ReactNode {
  const actions = useContext(TitleActionSlot);
  return actions === null ? null : createPortal(children, actions);
}
