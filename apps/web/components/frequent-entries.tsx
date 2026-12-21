'use client';

import { useTranslations } from 'next-intl';
import { type ChartOutput, type EntryFormMode, type EntryTemplateOutput } from '@repo/contracts';
import { PencilIcon, TrashIcon } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { BUTTON } from './control-classes';
import { RowIconButton } from './row-icon-button';
import { DeleteEntryTemplateDialog, type DeleteEntryTemplateAction } from './delete-entry-template-dialog';
import {
  EntryTemplateDialog,
  type AddEntryTemplateAction,
  type EditEntryTemplateAction,
} from './entry-template-dialog';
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
  readonly editAction: EditEntryTemplateAction;
  readonly deleteAction: DeleteEntryTemplateAction;
  readonly children: ReactNode;
};

type TemplateListProps = {
  readonly templates: readonly EntryTemplateOutput[];
  readonly onAdd: (opener: HTMLButtonElement) => void;
  readonly onEdit: (template: EntryTemplateOutput, opener: HTMLElement) => void;
  readonly onDelete: (template: EntryTemplateOutput, opener: HTMLElement) => void;
  readonly onChoose: (template: EntryTemplateOutput) => void;
};

function TemplateList({ templates, onAdd, onEdit, onDelete, onChoose }: TemplateListProps): ReactNode {
  const t = useTranslations('entryTemplates');
  const [managing, setManaging] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const shown = useRef(templates.length);
  const titleIds = useId();
  const titleIdOf = (template: EntryTemplateOutput): string => [titleIds, template.id].join(':');

  useEffect(() => {
    toggle.current?.focus();
  }, []);

  useEffect(() => {
    const fewer = templates.length < shown.current;
    shown.current = templates.length;
    if (fewer && document.activeElement === document.body) {
      toggle.current?.focus();
    }
  }, [templates.length]);

  return (
    <div className="flex flex-col gap-2 max-wide:px-4 max-wide:pt-3 max-wide:pb-5">
      {templates.length === 0 ? (
        <p className={`px-2 pt-1 text-text-muted ${typeClasses['body-sm']}`}>{t('empty')}</p>
      ) : (
        <ul className="flex max-h-[min(20rem,45dvh)] flex-col overflow-y-auto">
          {templates.map((template) => (
            <li
              key={template.id}
              className={`flex items-center gap-2 ${typeClasses['body-dense']}`}
            >
              {managing ? (
                <>
                  <span id={titleIdOf(template)} className="min-w-0 grow px-2 py-2 text-text wrap-anywhere">
                    {template.title}
                  </span>
                  <span className="flex shrink-0 items-center gap-2 pr-2">
                    <RowIconButton
                      held={false}
                      describedBy={titleIdOf(template)}
                      label={t('edit')}
                      onPress={(opener) => {
                        onEdit(template, opener);
                      }}
                    >
                      <PencilIcon />
                    </RowIconButton>
                    <RowIconButton
                      held={false}
                      describedBy={titleIdOf(template)}
                      label={t('delete')}
                      onPress={(opener) => {
                        onDelete(template, opener);
                      }}
                    >
                      <TrashIcon />
                    </RowIconButton>
                  </span>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onChoose(template);
                  }}
                  className={TEMPLATE_ROW}
                >
                  {template.title}
                </button>
              )}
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
  editAction,
  deleteAction,
  children,
}: FrequentEntriesProps): ReactNode {
  const t = useTranslations('entryTemplates');
  const surface = usePickerSurface({ floating: true });
  const templateDialog = useRef<OpenableDialog>(null);
  const deletingDialog = useRef<OpenableDialog>(null);
  const [editing, setEditing] = useState<EntryTemplateOutput>();
  const [deleting, setDeleting] = useState<EntryTemplateOutput>();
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
                setEditing(undefined);
                templateDialog.current?.open(opener);
              }}
              onEdit={(template, opener) => {
                setEditing(template);
                templateDialog.current?.open(opener);
              }}
              onDelete={(template, opener) => {
                setDeleting(template);
                deletingDialog.current?.open(opener);
              }}
            />
          )}
        </PickerPanel>
      </div>
      <EntryTemplateDialog
        ref={templateDialog}
        chart={chart}
        entryFormMode={entryFormMode}
        action={editing === undefined ? addAction : editAction.bind(null, editing.id)}
        template={editing}
      />
      <DeleteEntryTemplateDialog ref={deletingDialog} template={deleting} action={deleteAction} />
    </FrequentEntriesContext>
  );
}
