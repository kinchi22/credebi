'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  movedInTemplates,
  type ChartOutput,
  type EntryFormMode,
  type EntryTemplateOutput,
  type MoveEntryTemplateInput,
} from '@repo/contracts';
import { EllipsisIcon } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from 'react';
import { ActionMenu } from './action-menu';
import { BUTTON, ROW_ICON_BUTTON } from './control-classes';
import { templateAmountText } from './entry-template-amount';
import { takesFocusAfterRetry } from './focus-after-retry';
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
import { TemplateDrag, TemplateRow, type MoveEntryTemplateAction } from './entry-template-drag';
import { useHeldMove } from './use-held-move';
import { PickerPanel, usePickerSurface } from './picker-surface';
import { DANGER_TEXT } from './text-classes';
import { type OpenableDialog } from './use-modal-dialog';

const POPOVER_WIDTH = 'w-80';
const MENU_WRAPPER = 'contents';
const TEMPLATE_ROW =
  'flex min-w-0 grow flex-wrap items-baseline gap-x-2 py-2 text-left text-text wrap-anywhere hover:bg-surface-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus';

export type FrequentEntriesProps = {
  readonly templates: readonly EntryTemplateOutput[];
  readonly missedRefreshes: number;
  readonly chart: ChartOutput;
  readonly entryFormMode: EntryFormMode;
  readonly addAction: AddEntryTemplateAction;
  readonly editAction: EditEntryTemplateAction;
  readonly deleteAction: DeleteEntryTemplateAction;
  readonly moveAction: MoveEntryTemplateAction;
  readonly children: ReactNode;
};

function TemplateAmount({ template }: { readonly template: EntryTemplateOutput }): ReactNode {
  return (
    <span className={`ml-auto shrink-0 text-text ${typeClasses.figure}`}>{templateAmountText(template)}</span>
  );
}

type OutOfDateNoticeProps = {
  readonly missedRefreshes: number;
  readonly retrying: boolean;
  readonly onRetry: () => void;
};

type TemplateListProps = OutOfDateNoticeProps & {
  readonly templates: readonly EntryTemplateOutput[];
  readonly onAdd: (opener: HTMLButtonElement) => void;
  readonly onEdit: (template: EntryTemplateOutput, opener: HTMLElement) => void;
  readonly onDelete: (template: EntryTemplateOutput, opener: HTMLElement) => void;
  readonly onChoose: (template: EntryTemplateOutput) => void;
  readonly onMove: MoveEntryTemplateAction;
  readonly onPickUp: (picked: boolean) => void;
};

function OutOfDateNotice({ missedRefreshes, retrying, onRetry }: OutOfDateNoticeProps): ReactNode {
  const t = useTranslations();
  return (
    <div className="flex flex-col items-start gap-2 px-2 pt-1">
      <p key={missedRefreshes} role="alert" className={`${DANGER_TEXT} ${typeClasses['body-sm']}`}>
        {t('entryTemplates.outOfDate')}
      </p>
      <button
        type="button"
        aria-disabled={retrying}
        onClick={() => {
          if (!retrying) onRetry();
        }}
        className={BUTTON}
      >
        {t('sectionState.tryAgain')}
      </button>
    </div>
  );
}

function TemplateList({
  templates,
  missedRefreshes,
  retrying,
  onRetry,
  onAdd,
  onEdit,
  onDelete,
  onChoose,
  onMove,
  onPickUp,
}: TemplateListProps): ReactNode {
  const t = useTranslations('entryTemplates');
  const rowActions = useTranslations('entryList')('actions');
  const {
    shown: listed,
    held,
    refusal: moveRefusal,
    move,
  } = useHeldMove<readonly EntryTemplateOutput[], MoveEntryTemplateInput>(templates, movedInTemplates, onMove);
  const addButton = useRef<HTMLButtonElement>(null);
  const shown = useRef(templates.length);
  const retried = useRef(false);
  const outOfDate = missedRefreshes > 0;
  const titleIds = useId();
  const titleIdOf = (template: EntryTemplateOutput): string => [titleIds, template.id].join(':');

  useEffect(() => {
    addButton.current?.focus();
  }, []);

  useEffect(() => {
    const fewer = templates.length < shown.current;
    shown.current = templates.length;
    if (fewer && document.activeElement === document.body) {
      addButton.current?.focus();
    }
  }, [templates.length]);

  useEffect(() => {
    if (!retried.current) return;
    retried.current = false;
    if (missedRefreshes === 0 && takesFocusAfterRetry(document.activeElement, addButton.current)) {
      addButton.current?.focus();
    }
  }, [missedRefreshes]);

  return (
    <div className="flex flex-col gap-2 max-wide:px-4 max-wide:pt-3 max-wide:pb-5">
      {outOfDate ? (
        <OutOfDateNotice
          missedRefreshes={missedRefreshes}
          retrying={retrying}
          onRetry={() => {
            retried.current = true;
            onRetry();
          }}
        />
      ) : null}
      {moveRefusal === undefined ? null : (
        <p role="alert" className={`px-2 ${DANGER_TEXT} ${typeClasses['body-sm']}`}>
          {t(`moveRefusals.${moveRefusal}`)}
        </p>
      )}
      {templates.length === 0 ? (
        outOfDate ? null : <p className={`px-2 pt-1 text-text-muted ${typeClasses['body-sm']}`}>{t('empty')}</p>
      ) : (
        <TemplateDrag templates={listed} held={held} onPickUp={onPickUp} onMove={move}>
          <ul
            aria-busy={held}
            className={`flex max-h-[min(20rem,45dvh)] flex-col overflow-y-auto ${held ? 'opacity-60' : ''}`}
          >
            {listed.map((template) => (
              <TemplateRow
                key={template.id}
                template={template}
                className={`flex items-center gap-2 pl-2 ${typeClasses['body-dense']}`}
              >
                {(grip) => (
                  <>
                    {grip}
                    <button
                      type="button"
                      onClick={() => {
                        onChoose(template);
                      }}
                      className={TEMPLATE_ROW}
                    >
                      <span id={titleIdOf(template)} className="min-w-0 grow basis-12 wrap-anywhere">
                        {template.title}
                      </span>
                      <TemplateAmount template={template} />
                    </button>
                    <span className="flex shrink-0 items-center pr-2">
                      <ActionMenu
                        items={[
                          { id: 'edit', label: t('edit') },
                          { id: 'delete', label: t('delete') },
                        ]}
                        start={0}
                        onChoose={(id, trigger) => {
                          if (trigger === null) return;
                          ({ edit: onEdit, delete: onDelete })[id](template, trigger);
                        }}
                        menuLabel={rowActions}
                        triggerLabel={rowActions}
                        triggerClassName={ROW_ICON_BUTTON}
                        wrapperClassName={MENU_WRAPPER}
                        placement={{ edge: 'right', inTopLayer: true }}
                        disabled={held}
                        describedBy={titleIdOf(template)}
                      >
                        <EllipsisIcon />
                      </ActionMenu>
                    </span>
                  </>
                )}
              </TemplateRow>
            ))}
          </ul>
        </TemplateDrag>
      )}
      <div className="flex border-t border-border pt-2">
        <button
          ref={addButton}
          type="button"
          onClick={(event) => {
            onAdd(event.currentTarget);
          }}
          className={BUTTON}
        >
          {t('add')}
        </button>
      </div>
    </div>
  );
}

export function FrequentEntries({
  templates,
  missedRefreshes,
  chart,
  entryFormMode,
  addAction,
  editAction,
  deleteAction,
  moveAction,
  children,
}: FrequentEntriesProps): ReactNode {
  const t = useTranslations('entryTemplates');
  const surface = usePickerSurface({ floating: true });
  const router = useRouter();
  const [retrying, startRetry] = useTransition();
  const templateDialog = useRef<OpenableDialog>(null);
  const deletingDialog = useRef<OpenableDialog>(null);
  const [editing, setEditing] = useState<EntryTemplateOutput>();
  const [deleting, setDeleting] = useState<EntryTemplateOutput>();
  const filler = useRef<TemplateFiller>(undefined);
  const pickedUp = useRef(false);
  const onPickUp = useCallback((picked: boolean): void => {
    pickedUp.current = picked;
  }, []);
  const [register] = useState<RegisterTemplateFiller>(() => (next: TemplateFiller) => {
    filler.current = next;
    return () => {
      filler.current = undefined;
    };
  });

  return (
    <FrequentEntriesContext value={surface}>
      <TemplateFillerContext value={register}>{children}</TemplateFillerContext>
      <div
        className="contents"
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || !pickedUp.current) {
            surface.rootProps.onKeyDown(event);
          }
        }}
      >
        <PickerPanel
          surface={surface}
          label={t('title')}
          closeLabel={t('close')}
          className={POPOVER_WIDTH}
        >
          {() => (
            <TemplateList
              templates={templates}
              missedRefreshes={missedRefreshes}
              retrying={retrying}
              onRetry={() => {
                startRetry(() => {
                  router.refresh();
                });
              }}
              onPickUp={onPickUp}
              onMove={moveAction}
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
