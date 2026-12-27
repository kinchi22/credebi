'use client';

import { useRouter } from 'next/navigation';
import { useFormatter, useTranslations } from 'next-intl';
import {
  movedInTemplates,
  type ChartOutput,
  type EntryFormMode,
  type EntryTemplateOutput,
  type ListedEntryTemplateOutput,
  type MoveEntryTemplateInput,
} from '@repo/contracts';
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
import { BUTTON } from './control-classes';
import { RowActionMenu } from './row-action-menu';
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
import { localDayOf } from './local-day';
import { recurringRows, rowDayFormat, type RecurringRow } from './recurring-rows';
import { SheetPanels, SheetTabs, useSheetTabs } from './sheet';
import { useBrowserToday } from './use-browser-today';
import { useWide } from './use-wide';
import { DANGER_TEXT } from './text-classes';
import { type OpenableDialog } from './use-modal-dialog';

const TEMPLATE_TABS = ['frequent', 'recurring'] as const;

type TemplateTab = (typeof TEMPLATE_TABS)[number];

const LIST = 'flex max-h-[min(20rem,45dvh)] touch-pan-y flex-col overflow-y-auto';

const ROW = `flex items-center gap-2 rounded-control pl-2 ${typeClasses['body-dense']}`;

const EMPTY = `px-2 pt-1 text-text-muted ${typeClasses['body-sm']}`;

const POPOVER_WIDTH = 'w-80';
const TEMPLATE_ROW =
  'flex min-w-0 grow flex-wrap items-baseline gap-x-2 py-2 text-left text-text wrap-anywhere focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus';

const BADGE = 'inline-block rounded-control bg-badge px-1.5 whitespace-nowrap text-text-muted text-label font-sans';

export type FrequentEntriesProps = {
  readonly templates: readonly ListedEntryTemplateOutput[];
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
  readonly recurring: readonly RecurringRow[];
  readonly today: string | undefined;
  readonly tab: TemplateTab;
  readonly onShowTab: (tab: TemplateTab) => void;
  readonly saves: number;
  readonly onAdd: (opener: HTMLButtonElement) => void;
  readonly onEdit: (template: EntryTemplateOutput, opener: HTMLElement) => void;
  readonly onDelete: (template: EntryTemplateOutput, opener: HTMLElement) => void;
  readonly onChoose: TemplateFiller;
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

type TemplateRowContentProps = {
  readonly template: EntryTemplateOutput;
  readonly titleId: string;
  readonly held: boolean;
  readonly onEdit: (template: EntryTemplateOutput, opener: HTMLElement) => void;
  readonly onDelete: (template: EntryTemplateOutput, opener: HTMLElement) => void;
  readonly onChoose: (template: EntryTemplateOutput) => void;
  readonly repeatLabel?: string;
  readonly children?: ReactNode;
};

function TemplateRowContent({
  template,
  titleId,
  held,
  onEdit,
  onDelete,
  onChoose,
  repeatLabel,
  children,
}: TemplateRowContentProps): ReactNode {
  const t = useTranslations('entryTemplates');
  return (
    <>
      <button
        type="button"
        aria-disabled={held}
        onClick={() => {
          if (!held) onChoose(template);
        }}
        className={TEMPLATE_ROW}
      >
        <span className="min-w-0 grow basis-12 wrap-anywhere">
          <span id={titleId}>{template.title}</span>
          {repeatLabel === undefined ? null : (
            <>
              {' '}
              <span className={BADGE}>{repeatLabel}</span>
            </>
          )}
        </span>
        {repeatLabel === undefined ? null : ' '}
        <TemplateAmount template={template} />
        {children}
      </button>
      <span className="flex shrink-0 items-center pr-2">
        <RowActionMenu
          items={[
            { id: 'edit', label: t('edit') },
            { id: 'delete', label: t('delete') },
          ]}
          onChoose={(id, trigger) => {
            if (trigger === null) return;
            ({ edit: onEdit, delete: onDelete })[id](template, trigger);
          }}
          inTopLayer
          disabled={held}
          describedBy={titleId}
        />
      </span>
    </>
  );
}

function RecurringDay({ day, due, today }: { readonly day: string; readonly due: boolean; readonly today: string | undefined }): ReactNode {
  const t = useTranslations('entryTemplates.due');
  const format = useFormatter();
  return (
    <>
      <span className={due ? 'font-semibold text-warning' : undefined}>
        {format.dateTime(new Date(day), rowDayFormat(day, today))}
      </span>
      {due ? <span className="sr-only"> {t(day === today ? 'today' : 'overdue')}</span> : null}
    </>
  );
}

function TemplateList({
  templates,
  recurring,
  today,
  tab,
  onShowTab,
  saves,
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
  const {
    shown: listed,
    held,
    refusal: moveRefusal,
    move,
  } = useHeldMove<readonly EntryTemplateOutput[], MoveEntryTemplateInput>(templates, movedInTemplates, onMove);
  const addButton = useRef<HTMLButtonElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const shown = useRef(templates.length);
  const retried = useRef(false);
  const saved = useRef(saves);
  const outOfDate = missedRefreshes > 0;
  const ids = useId();
  const wide = useWide();
  const titleIdOf = (template: EntryTemplateOutput): string => [ids, template.id].join(':');
  const tabs = useSheetTabs({ tabs: TEMPLATE_TABS, shown: tab, onShow: onShowTab, idBase: ids });
  const frequent = listed.filter((template) => template.repeat === null);

  useEffect(() => {
    root.current?.querySelector<HTMLButtonElement>('[role="tab"][aria-selected="true"]')?.focus();
  }, []);

  useEffect(() => {
    const fewer = templates.length < shown.current;
    shown.current = templates.length;
    if (fewer && document.activeElement === document.body) {
      addButton.current?.focus();
    }
  }, [templates.length]);

  useEffect(() => {
    if (saved.current === saves) return;
    saved.current = saves;
    const focused = document.activeElement;
    if (focused === document.body || focused?.closest('[inert]')) {
      addButton.current?.focus();
    }
  }, [saves]);

  useEffect(() => {
    if (!retried.current) return;
    retried.current = false;
    if (missedRefreshes === 0 && takesFocusAfterRetry(document.activeElement, addButton.current)) {
      addButton.current?.focus();
    }
  }, [missedRefreshes]);

  const rowProps = { held, onEdit, onDelete, onChoose };
  const rowClass = `${ROW} ${held ? '' : 'hover:bg-surface-hover'}`;
  const listProps = { 'aria-busy': held, className: `${LIST} ${held ? 'opacity-60' : ''}` };
  const visible = (of: TemplateTab): boolean => (wide ? tab === of : tabs.visible(of));
  const panelProps = (of: TemplateTab) => ({
    ...tabs.panel(of),
    className: visible(of) ? 'flex flex-col gap-2' : 'hidden',
  });

  const panels = (
    <>
      <div {...panelProps('frequent')}>
        {!visible('frequent') ? null : frequent.length === 0 ? (
          outOfDate ? null : <p className={EMPTY}>{t('empty')}</p>
        ) : (
          <TemplateDrag templates={frequent} held={held} onPickUp={onPickUp} onMove={move}>
            <ul {...listProps}>
              {frequent.map((template) => (
                <TemplateRow key={template.id} template={template} className={rowClass}>
                  {(grip) => (
                    <>
                      {grip}
                      <TemplateRowContent template={template} titleId={titleIdOf(template)} {...rowProps} />
                    </>
                  )}
                </TemplateRow>
              ))}
            </ul>
          </TemplateDrag>
        )}
      </div>
      <div {...panelProps('recurring')}>
        {!visible('recurring') ? null : recurring.length === 0 ? (
          outOfDate ? null : <p className={EMPTY}>{t('emptyRecurring')}</p>
        ) : (
          <ul {...listProps}>
            {recurring.map(({ template, every, day, due }) => (
              <li key={template.id} className={rowClass}>
                <TemplateRowContent
                  template={template}
                  titleId={titleIdOf(template)}
                  {...rowProps}
                  repeatLabel={t(`every.${every}`)}
                  onChoose={(chosen) => {
                    onChoose(chosen, day);
                  }}
                >
                  {day === undefined ? null : (
                    <>
                      {' '}
                      <span className={`basis-full text-text-muted ${typeClasses['body-sm']}`}>
                        <RecurringDay day={day} due={due} today={today} />
                      </span>
                    </>
                  )}
                </TemplateRowContent>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );

  return (
    <div ref={root} className="flex flex-col">
      <SheetTabs {...tabs.strip} label={(of) => t(`tabs.${of}`)} />
      <div className="flex flex-col gap-2 pt-2 max-wide:px-4 max-wide:pt-3 max-wide:pb-5">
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
        {wide ? <div>{panels}</div> : <SheetPanels {...tabs.area}>{panels}</SheetPanels>}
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
  const [tab, setTab] = useState<TemplateTab>('frequent');
  const [saves, setSaves] = useState(0);
  const today = useBrowserToday();
  const recurring = recurringRows(templates, today);
  const dueCount = recurring.filter(({ due }) => due).length;
  const filler = useRef<TemplateFiller>(undefined);
  const pickedUp = useRef(false);
  const onPickUp = useCallback((picked: boolean): void => {
    pickedUp.current = picked;
  }, []);
  const showSaved = useCallback((repeats: boolean): void => {
    setTab(repeats ? 'recurring' : 'frequent');
    setSaves((count) => count + 1);
  }, []);
  const [register] = useState<RegisterTemplateFiller>(() => (next: TemplateFiller) => {
    filler.current = next;
    return () => {
      filler.current = undefined;
    };
  });

  return (
    <FrequentEntriesContext
      value={{
        surface,
        dueCount,
        onOpen: () => {
          const due = recurringRows(templates, localDayOf(new Date())).some((row) => row.due);
          setTab(due ? 'recurring' : 'frequent');
        },
      }}
    >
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
              recurring={recurring}
              today={today}
              tab={tab}
              onShowTab={setTab}
              saves={saves}
              missedRefreshes={missedRefreshes}
              retrying={retrying}
              onRetry={() => {
                startRetry(() => {
                  router.refresh();
                });
              }}
              onPickUp={onPickUp}
              onMove={moveAction}
              onChoose={(template, day) => {
                surface.finish();
                filler.current?.(template, day);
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
        startsRepeating={editing === undefined && tab === 'recurring'}
        onSaved={showSaved}
      />
      <DeleteEntryTemplateDialog ref={deletingDialog} template={deleting} action={deleteAction} />
    </FrequentEntriesContext>
  );
}
