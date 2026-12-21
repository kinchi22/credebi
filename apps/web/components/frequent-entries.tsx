'use client';

import { useTranslations } from 'next-intl';
import { type ChartOutput, type EntryFormMode, type EntryTemplateOutput } from '@repo/contracts';
import { PencilIcon, TrashIcon } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { BUTTON, ROW_ICON_BUTTON } from './control-classes';
import { DeleteEntryTemplateDialog, type DeleteEntryTemplateAction } from './delete-entry-template-dialog';
import {
  EntryTemplateDialog,
  type AddEntryTemplateAction,
  type EditEntryTemplateAction,
} from './entry-template-dialog';
import { FrequentEntriesContext } from './frequent-entries-context';
import { PickerPanel, usePickerSurface } from './picker-surface';
import { type OpenableDialog } from './use-modal-dialog';

const POPOVER_WIDTH = 'w-80';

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
  readonly onEdit: (template: EntryTemplateOutput, opener: HTMLButtonElement) => void;
  readonly onDelete: (template: EntryTemplateOutput, opener: HTMLButtonElement) => void;
};

type RowButtonProps = {
  readonly label: string;
  readonly onPress: (opener: HTMLButtonElement) => void;
  readonly children: ReactNode;
};

function RowButton({ label, onPress, children }: RowButtonProps): ReactNode {
  return (
    <button
      type="button"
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

function TemplateList({ templates, onAdd, onEdit, onDelete }: TemplateListProps): ReactNode {
  const t = useTranslations('entryTemplates');
  const [managing, setManaging] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const shown = useRef(templates.length);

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
              className={`flex items-center gap-2 px-2 py-2 text-text ${typeClasses['body-dense']}`}
            >
              <span className="min-w-0 grow wrap-anywhere">{template.title}</span>
              {managing ? (
                <span className="flex shrink-0 items-center gap-2">
                  <RowButton
                    label={t('edit')}
                    onPress={(opener) => {
                      onEdit(template, opener);
                    }}
                  >
                    <PencilIcon />
                  </RowButton>
                  <RowButton
                    label={t('delete')}
                    onPress={(opener) => {
                      onDelete(template, opener);
                    }}
                  >
                    <TrashIcon />
                  </RowButton>
                </span>
              ) : null}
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
  const adding = useRef<OpenableDialog>(null);
  const editingDialog = useRef<OpenableDialog>(null);
  const deletingDialog = useRef<OpenableDialog>(null);
  const [editing, setEditing] = useState<EntryTemplateOutput>();
  const [deleting, setDeleting] = useState<EntryTemplateOutput>();

  return (
    <FrequentEntriesContext value={surface}>
      {children}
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
              onAdd={(opener) => {
                adding.current?.open(opener);
              }}
              onEdit={(template, opener) => {
                setEditing(template);
                editingDialog.current?.open(opener);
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
        ref={adding}
        chart={chart}
        entryFormMode={entryFormMode}
        action={addAction}
        editAction={editAction}
        template={undefined}
      />
      <EntryTemplateDialog
        ref={editingDialog}
        chart={chart}
        entryFormMode={entryFormMode}
        action={addAction}
        editAction={editAction}
        template={editing}
      />
      <DeleteEntryTemplateDialog ref={deletingDialog} template={deleting} action={deleteAction} />
    </FrequentEntriesContext>
  );
}
