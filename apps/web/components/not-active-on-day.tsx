'use client';

import { useTranslations } from 'next-intl';
import { GuardedLink } from './guarded-link';
import { useState, type MouseEvent, type ReactNode } from 'react';
import { SETTINGS_PATH } from '../server/return-path';
import { WarningWithHelpTip } from './help-tip';
import { isLine, lineHoldingSubmit, type AccountLine, type LinesOnDay } from './lines-on-day';
import { LINK } from './text-classes';

type NotActiveMarkProps = {
  readonly accountName: string;
  readonly lineRemovable: boolean;
};

export function NotActiveMark({ accountName, lineRemovable }: NotActiveMarkProps): ReactNode {
  const t = useTranslations();
  return (
    <WarningWithHelpTip message={t('notActiveOnDay.mark')}>
      {t.rich(
        lineRemovable ? 'notActiveOnDay.multiLine.explanation' : 'notActiveOnDay.twoLine.explanation',
        {
          account: accountName,
          settings: (chunks) => (
            <GuardedLink href={SETTINGS_PATH} className={LINK}>
              {chunks}
            </GuardedLink>
          ),
        },
      )}
    </WarningWithHelpTip>
  );
}

type Raised = AccountLine & {
  readonly day: string | undefined;
};

export type NotActiveHold<Line extends AccountLine> = {
  readonly refused: Line | undefined;
  readonly holdSubmit: ((event: MouseEvent<HTMLButtonElement>) => void) | undefined;
  readonly clear: () => void;
};

export function useNotActiveHold<Line extends AccountLine>(
  day: string | undefined,
  lines: LinesOnDay<Line>,
): NotActiveHold<Line> {
  const [raised, setRaised] = useState<Raised>();
  if (raised !== undefined && raised.day !== day) {
    setRaised(undefined);
  }
  const holding = lineHoldingSubmit(lines);

  return {
    refused:
      raised === undefined ? undefined : lines.notActive.find(isLine(raised.side, raised.account)),
    holdSubmit:
      holding === undefined
        ? undefined
        : (event) => {
            event.preventDefault();
            setRaised({ day, side: holding.side, account: holding.account });
          },
    clear: () => {
      setRaised(undefined);
    },
  };
}
