'use client';

import { type ScreenComponent } from '@repo/contracts';
import { typeClasses } from '@repo/ui/type-classes';
import { useTranslations } from 'next-intl';
import { useId, type ReactNode } from 'react';
import { BUTTON } from './control-classes';
import { GuardedLink } from './guarded-link';
import { SIGNED_IN_PAGES } from './signed-in-pages';
import { LINK } from './text-classes';

type Choice = Extract<ScreenComponent, { component: 'AccountChoice' }>;

type Answering = {
  readonly answered: boolean;
  readonly onChoose: (accountName: string) => void;
};

function AccountChoice({ choice, answered, onChoose }: Answering & { readonly choice: Choice }): ReactNode {
  const labelId = useId();
  return (
    <div role="group" aria-labelledby={labelId} className="flex flex-col gap-1">
      <p id={labelId} className={`font-medium text-text-muted ${typeClasses['body-sm']}`}>
        {choice.label}
      </p>
      <div className="flex flex-wrap gap-2">
        {choice.options.map(({ account, accountName }) => (
          <button
            key={account}
            type="button"
            aria-disabled={answered}
            className={`${BUTTON} max-w-full wrap-anywhere`}
            onClick={() => {
              if (!answered) onChoose(accountName);
            }}
          >
            {accountName}
          </button>
        ))}
      </div>
    </div>
  );
}

export function GeneratedScreen({
  components,
  answered,
  onChoose,
}: Answering & { readonly components: readonly ScreenComponent[] }): ReactNode {
  const t = useTranslations();
  const byId = new Map(components.map((component) => [component.id, component]));

  const draw = (id: string): ReactNode => {
    const component = byId.get(id);
    switch (component?.component) {
      case 'Stack':
        return (
          <div key={id} className="flex flex-col items-start gap-2">
            {component.children.map(draw)}
          </div>
        );
      case 'Say':
        return (
          <p key={id} className={`whitespace-pre-wrap wrap-anywhere ${typeClasses.body}`}>
            {component.text}
          </p>
        );
      case 'AccountChoice':
        return <AccountChoice key={id} choice={component} answered={answered} onChoose={onChoose} />;
      case 'PageLink': {
        const { href, label } = SIGNED_IN_PAGES[component.page];
        return (
          <GuardedLink key={id} href={href} className={`${LINK} ${typeClasses.body}`}>
            {t(label)}
          </GuardedLink>
        );
      }
      case undefined:
        return null;
    }
  };

  return draw('root');
}
