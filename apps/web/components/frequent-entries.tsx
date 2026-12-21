'use client';

import { useTranslations } from 'next-intl';
import { type ChartOutput, type EntryFormMode, type EntryTemplateOutput } from '@repo/contracts';
import { typeClasses } from '@repo/ui/type-classes';
import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { BUTTON } from './control-classes';
import { EntryTemplateDialog, type AddEntryTemplateAction } from './entry-template-dialog';
import {
  FrequentEntriesContext,
  TemplateFillerContext,
  type RegisterTemplateFiller,
  type TemplateFiller,
} from './frequent-entries-context';
import { PickerPanel, usePickerSurface } from './picker-surface';
import { type OpenableDialog } from './use-modal-dialog';

const POPOVER_WIDTH = 'w-80';
const TEMPLATE_ROW =
  'w-full px-2 py-2 text-left text-text wrap-anywhere hover:bg-surface-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus';

export type FrequentEntriesProps = {
  readonly templates: readonly EntryTemplateOutput[];
  readonly chart: ChartOutput;
  readonly entryFormMode: EntryFormMode;
  readonly addAction: AddEntryTemplateAction;
  readonly children: ReactNode;
};

type TemplateListProps = {
  readonly templates: readonly EntryTemplateOutput[];
  readonly onAdd: (opener: HTMLButtonElement) => void;
  readonly onChoose: (template: EntryTemplateOutput) => void;
};

function TemplateList({ templates, onAdd, onChoose }: TemplateListProps): ReactNode {
  const t = useTranslations('entryTemplates');
  const [managing, setManaging] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    toggle.current?.focus();
  }, []);

  return (
    <div className="flex flex-col gap-2 max-wide:px-4 max-wide:pt-3 max-wide:pb-5">
      {templates.length === 0 ? (
        <p className={`px-2 pt-1 text-text-muted ${typeClasses['body-sm']}`}>{t('empty')}</p>
      ) : (
        <ul className="flex max-h-[min(20rem,45dvh)] flex-col overflow-y-auto">
          {templates.map((template) => (
            <li key={template.id} className={typeClasses['body-dense']}>
              <button
                type="button"
                aria-disabled={managing}
                onClick={() => {
                  if (!managing) {
                    onChoose(template);
                  }
                }}
                className={TEMPLATE_ROW}
              >
                {template.title}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-center justify-between gap-2 border-t border-border pt-2">
        {managing ? (
          <button
            type="button"
            onClick={(event) => {
              onAdd(event.currentTarget);
            }}
            className={BUTTON}
          >
            {t('add')}
          </button>
        ) : (
          <span />
        )}
        <button
          ref={toggle}
          type="button"
          onClick={() => {
            setManaging(!managing);
          }}
          className={BUTTON}
        >
          {managing ? t('done') : t('manage')}
        </button>
      </div>
    </div>
  );
}

export function FrequentEntries({
  templates,
  chart,
  entryFormMode,
  addAction,
  children,
}: FrequentEntriesProps): ReactNode {
  const t = useTranslations('entryTemplates');
  const surface = usePickerSurface({ floating: true });
  const adding = useRef<OpenableDialog>(null);
  const filler = useRef<TemplateFiller>(undefined);
  const [register] = useState<RegisterTemplateFiller>(() => (next: TemplateFiller) => {
    filler.current = next;
    return () => {
      filler.current = undefined;
    };
  });

  return (
    <FrequentEntriesContext value={surface}>
      <TemplateFillerContext value={register}>{children}</TemplateFillerContext>
      <div className="contents" onKeyDown={surface.rootProps.onKeyDown}>
        <PickerPanel
          surface={surface}
          label={t('title')}
          closeLabel={t('close')}
          className={POPOVER_WIDTH}
        >
          {() => (
            <TemplateList
              templates={templates}
              onChoose={(template) => {
                surface.finish();
                filler.current?.(template);
              }}
              onAdd={(opener) => {
                adding.current?.open(opener);
              }}
            />
          )}
        </PickerPanel>
      </div>
      <EntryTemplateDialog
        ref={adding}
        chart={chart}
        entryFormMode={entryFormMode}
        action={addAction}
      />
    </FrequentEntriesContext>
  );
}
