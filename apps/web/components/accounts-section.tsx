'use client';

import { hasEndedBy } from '@repo/core/accounts';
import { useTranslations } from 'next-intl';
import {
  accountTypeSchema,
  groupsIn,
  movedInChart,
  nodesOfType,
  type AccountGroupOutput,
  type AccountOutput,
  type AccountType,
  type ChartNodeOutput,
  type ChartOutput,
  type ChartPlace,
  type MoveChartNodeInput,
} from '@repo/contracts';
import { ArchiveBoxIcon, PANEL, PencilIcon, PlusIcon, TrashIcon } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import {
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  AccountDialog,
  type ChartActions,
  type ChartChange,
  type AccountDialogTarget,
} from './account-dialog';
import { FixedMark } from './fixed-mark';
import { PanelIconButton } from './help-tip';
import {
  branchesOf,
  rowToFocus,
  shownInSection,
  type Branch,
  type ChartRowRef,
  type SectionFilter,
} from './chart-tree';
import { ChartDrag, ChartList, ChartRow, EndZone, GroupHeading, useRowReveal } from './chart-drag';
import { useHeldMove } from './use-held-move';
import { useBrowserToday } from './use-browser-today';
import {
  DeleteAccountDialog,
  type ChartDeletions,
  type DeleteAccountTarget,
} from './delete-account-dialog';
import { LEGEND, SETTINGS_SECTION } from './control-classes';
import { RowIconButton } from './row-icon-button';
import { watched } from './section-action';
import { useSectionAction } from './section-error-boundary';
import { useModalDialog } from './use-modal-dialog';
import { DANGER_TEXT } from './text-classes';
import { GroupFolder, TreeBranch } from './tree-branch';
import { CLEAR_OF_TOP_BAR } from './top-bar-classes';
import { Band } from './type-band';

export type AccountsSectionProps = {
  readonly chart: ChartOutput;
  readonly actions: ChartActions &
    ChartDeletions & {
      readonly moveChartNode: (move: MoveChartNodeInput) => Promise<ChartChange>;
    };
};

type Open = (target: AccountDialogTarget, opener: HTMLElement) => void;

type OpenDelete = (target: DeleteAccountTarget, opener: HTMLElement) => void;

type RowButton = 'edit' | 'delete';

type Opened = {
  readonly opener: HTMLElement;
  readonly accountType: AccountType;
  readonly row: (Pick<ChartRowRef, 'id'> & { readonly button: RowButton }) | undefined;
  readonly chart: readonly ChartNodeOutput[];
};

const ADD_ACCOUNT = 'add-account';

const EDIT: RowButton = 'edit';

const DELETE: RowButton = 'delete';

type RowActions = {
  readonly rowId: string;
  readonly held: boolean;
  readonly groupName?: string;
  readonly onAdd?: (opener: HTMLElement) => void;
  readonly onEdit: (opener: HTMLElement) => void;
  readonly onDelete: (opener: HTMLElement) => void;
};

const startsLater = (account: AccountOutput, today: string | undefined): boolean =>
  today !== undefined && account.activeFrom > today;

const BAND_BUTTON = 'text-accent-text-hover hover:underline';

function AddToGroupButton({ held, groupName, onAdd }: RowActions): ReactNode {
  const t = useTranslations();
  return onAdd === undefined || groupName === undefined ? null : (
    <RowIconButton
      held={held}
      label={t('accountsSection.addAccountTo', { name: groupName })}
      onPress={onAdd}
    >
      <PlusIcon />
    </RowIconButton>
  );
}

function RowButtons({ rowId, held, onEdit, onDelete }: RowActions): ReactNode {
  const t = useTranslations();
  const { actions } = useRowReveal();
  return (
    <span data-row={rowId} className={`ml-auto flex shrink-0 items-center gap-2 ${actions}`}>
      <RowIconButton held={held} name={EDIT} label={t('accountsSection.edit')} onPress={onEdit}>
        <PencilIcon />
      </RowIconButton>
      <RowIconButton held={held} name={DELETE} label={t('accountsSection.delete')} onPress={onDelete}>
        <TrashIcon />
      </RowIconButton>
    </span>
  );
}

function Description({ text }: { readonly text: string | null }): ReactNode {
  return text === null ? null : (
    <span className={`${typeClasses['body-dense']} wrap-anywhere text-text-muted`}>{text}</span>
  );
}

function AccountRow({
  account,
  today,
  branch,
  ...actions
}: RowActions & {
  readonly account: AccountOutput;
  readonly today: string | undefined;
  readonly branch: Branch | undefined;
}): ReactNode {
  const t = useTranslations();
  const endDay = today !== undefined && hasEndedBy(account, today) ? account.activeUntil : null;
  const ended = endDay !== null;
  const { frame } = useRowReveal();
  return (
    <ChartRow
      node={{ kind: 'account', id: account.id }}
      place={{ accountType: account.accountType, groupId: account.groupId }}
      className="flex items-stretch gap-1"
    >
      {(grip) => (
        <>
          {branch === undefined ? null : <TreeBranch branch={branch} />}
          <div data-line className={`flex min-w-0 flex-1 items-center gap-2 py-1.5 ${CLEAR_OF_TOP_BAR} ${frame}`}>
            {grip}
            <div className="flex min-w-0 flex-1 flex-col">
              <div className="relative wrap-anywhere">
                <span className={ended ? 'text-text-muted' : undefined}>{account.name}</span>
                {account.fixed ? <FixedMark /> : null}
                {ended ? (
                  <PanelIconButton
                    label={t('accountsSection.ended', { name: account.name })}
                    icon={<ArchiveBoxIcon />}
                    disabled={actions.held}
                    className="-mt-1.25 -mb-0.75 align-middle"
                    fitsContent
                  >
                    {t.rich('accountsSection.endedPeriod', {
                      start: account.activeFrom,
                      end: endDay,
                      first: (chunks) => (
                        <time dateTime={account.activeFrom} className={typeClasses.date}>
                          {chunks}
                        </time>
                      ),
                      last: (chunks) => (
                        <time dateTime={endDay} className={typeClasses.date}>
                          {chunks}
                        </time>
                      ),
                    })}
                  </PanelIconButton>
                ) : null}
                {startsLater(account, today) ? (
                  <span className={`ml-2 ${typeClasses.date} text-text-muted`}>
                    {t.rich('accountsSection.startsOn', {
                      date: account.activeFrom,
                      day: (chunks) => <time dateTime={account.activeFrom}>{chunks}</time>,
                    })}
                  </span>
                ) : null}
              </div>
              <Description text={account.description} />
            </div>
            <RowButtons {...actions} />
          </div>
        </>
      )}
    </ChartRow>
  );
}

type Rows = SectionFilter & {
  readonly held: boolean;
  readonly open: Open;
  readonly openDelete: OpenDelete;
};

const shownAccounts = (accounts: readonly AccountOutput[], filter: SectionFilter): AccountOutput[] =>
  accounts.filter(shownInSection(filter));

function AccountRows({
  accounts,
  inGroup,
  open,
  openDelete,
  ...shown
}: Rows & {
  readonly accounts: readonly AccountOutput[];
  readonly inGroup: boolean;
}): ReactNode {
  const branches = branchesOf(accounts, shownInSection(shown));
  return shownAccounts(accounts, shown).map((account) => (
    <AccountRow
      key={account.id}
      rowId={account.id}
      account={account}
      today={shown.today}
      branch={inGroup ? branches.get(account.id) : undefined}
      held={shown.held}
      onEdit={(opener) => {
        open({ kind: 'account', accountType: account.accountType, editing: account }, opener);
      }}
      onDelete={(opener) => {
        openDelete(
          { kind: 'account', accountType: account.accountType, id: account.id, name: account.name },
          opener,
        );
      }}
    />
  ));
}

function GroupRow({
  group,
  shownIds,
  children,
  ...actions
}: RowActions & {
  readonly group: AccountGroupOutput;
  readonly shownIds: readonly string[];
  readonly children: ReactNode;
}): ReactNode {
  return (
    <ChartRow
      node={{ kind: 'group', id: group.id }}
      place={{ accountType: group.accountType, groupId: null }}
    >
      {(grip) => (
        <>
          <GroupHeading accountType={group.accountType} groupId={group.id}>
            {grip}
            <GroupFolder size={16} />
            <span className="flex min-w-0 flex-col">
              <span className="flex items-center gap-1">
                <span className="min-w-0 font-semibold wrap-anywhere">{group.name}</span>
                <AddToGroupButton {...actions} />
              </span>
              <Description text={group.description} />
            </span>
            <RowButtons {...actions} />
          </GroupHeading>
          <ChartList
            place={{ accountType: group.accountType, groupId: group.id }}
            ids={shownIds}
            className={shownIds.length === 0 ? 'min-h-8 pl-5.5' : 'pl-5.5'}
          >
            {children}
          </ChartList>
        </>
      )}
    </ChartRow>
  );
}

function SectionBand({
  accountType,
  id,
  held,
  open,
}: {
  readonly accountType: AccountType;
  readonly id: string;
  readonly held: boolean;
  readonly open: Open;
}): ReactNode {
  const t = useTranslations();
  return (
    <Band accountType={accountType} id={id} className="px-3 py-2">
      <span className="flex gap-3">
        <button
          type="button"
          name={ADD_ACCOUNT}
          disabled={held}
          aria-label={t('accountsSection.addAccount')}
          onClick={(event) => {
            open({ kind: 'account', accountType, editing: undefined }, event.currentTarget);
          }}
          className={`${BAND_BUTTON} ${CLEAR_OF_TOP_BAR}`}
        >
          {t('accountsSection.addAccountText')}
        </button>
        <button
          type="button"
          disabled={held}
          aria-label={t('accountsSection.addGroup')}
          onClick={(event) => {
            open({ kind: 'group', accountType, editing: undefined }, event.currentTarget);
          }}
          className={BAND_BUTTON}
        >
          {t('accountsSection.addGroupText')}
        </button>
      </span>
    </Band>
  );
}

const shownIdsOf = (nodes: readonly ChartNodeOutput[], rows: Rows): string[] =>
  nodes.flatMap((node) =>
    node.kind === 'group'
      ? [node.group.id]
      : shownAccounts([node.account], rows).map((account): string => account.id),
  );

const TYPE_PLACEMENT: Readonly<Record<AccountType, string>> = {
  asset: 'split:col-start-1 split:row-span-2 split:row-start-1',
  liability: 'split:col-start-2 split:row-start-1',
  equity: 'split:col-start-2 split:row-start-2',
  revenue: 'split:col-start-2 split:row-start-3',
  expense: 'split:col-start-1 split:row-start-3',
};

function TypeList({
  accountType,
  chart,
  rows,
}: {
  readonly accountType: AccountType;
  readonly chart: readonly ChartNodeOutput[];
  readonly rows: Rows;
}): ReactNode {
  const { held, open, openDelete } = rows;
  const nodes = nodesOfType(chart, accountType);
  const place: ChartPlace = { accountType, groupId: null };

  return (
    <ChartList place={place} ids={shownIdsOf(nodes, rows)} className="px-2">
      {nodes.map((node) =>
        node.kind === 'account' ? (
          <AccountRows key={node.account.id} accounts={[node.account]} inGroup={false} {...rows} />
        ) : (
          <GroupRow
            key={node.group.id}
            group={node.group}
            rowId={node.group.id}
            held={held}
            shownIds={shownAccounts(node.accounts, rows).map((account) => account.id)}
            groupName={node.group.name}
            onAdd={(opener) => {
              open(
                {
                  kind: 'account',
                  accountType,
                  editing: undefined,
                  initialGroupId: node.group.id,
                },
                opener,
              );
            }}
            onEdit={(opener) => {
              open({ kind: 'group', accountType, editing: node.group }, opener);
            }}
            onDelete={(opener) => {
              openDelete(
                { kind: 'group', accountType, id: node.group.id, name: node.group.name },
                opener,
              );
            }}
          >
            <AccountRows accounts={node.accounts} inGroup {...rows} />
          </GroupRow>
        ),
      )}
    </ChartList>
  );
}

export function AccountsSection({ chart, actions }: AccountsSectionProps): ReactNode {
  const t = useTranslations();
  const titleId = useId();
  const bandId = useId();
  const today = useBrowserToday();
  const dialog = useModalDialog({ closesWhenWide: false });
  const deleteDialog = useModalDialog({ closesWhenWide: false });
  const [target, setTarget] = useState<AccountDialogTarget>();
  const [deleteTarget, setDeleteTarget] = useState<DeleteAccountTarget>();
  const [showEnded, setShowEnded] = useState(false);
  const {
    shown,
    held,
    refusal: moveRefusal,
    move,
  } = useHeldMove<readonly ChartNodeOutput[], MoveChartNodeInput>(chart, movedInChart, actions.moveChartNode);

  const section = useRef<HTMLElement>(null);
  const opened = useRef<Opened>(undefined);
  const sectionAction = useSectionAction();

  useEffect(() => {
    sectionAction.forget();
  }, [chart, sectionAction]);

  const closed = !dialog.open && !deleteDialog.open;

  const keepPlace = useEffectEvent((): void => {
    const from = opened.current;
    opened.current = undefined;
    if (from === undefined || from.opener.isConnected) return;
    const { accountType, row } = from;
    const next =
      row === undefined
        ? undefined
        : rowToFocus(from.chart, shown, { showEnded, today }, { accountType, id: row.id });
    const control = section.current?.querySelector<HTMLElement>(
      row === undefined || next === undefined
        ? `[data-type="${accountType}"] button[name="${ADD_ACCOUNT}"]`
        : `[data-row="${CSS.escape(next)}"] button[name="${row.button}"]`,
    );
    (control?.closest('[data-line]') ?? control)?.scrollIntoView({ block: 'nearest' });
    control?.focus();
  });

  useLayoutEffect(() => {
    if (closed) keepPlace();
  }, [closed]);

  const open: Open = (next, opener) => {
    opened.current = {
      opener,
      accountType: next.accountType,
      row: next.editing === undefined ? undefined : { id: next.editing.id, button: EDIT },
      chart: shown,
    };
    setTarget(next);
    dialog.show(opener);
  };

  const openDelete: OpenDelete = (next, opener) => {
    opened.current = {
      opener,
      accountType: next.accountType,
      row: { id: next.id, button: DELETE },
      chart: shown,
    };
    setDeleteTarget(next);
    deleteDialog.show(opener);
  };

  const rows: Rows = { today, held, showEnded, open, openDelete };
  const stillWhileHeld = held ? 'opacity-60' : '';

  const watchedActions: ChartActions & ChartDeletions = {
    addAccount: (type, form) => watched(sectionAction, () => actions.addAccount(type, form)),
    editAccount: (id, form) => watched(sectionAction, () => actions.editAccount(id, form)),
    addAccountGroup: (type, form) => watched(sectionAction, () => actions.addAccountGroup(type, form)),
    editAccountGroup: (id, form) => watched(sectionAction, () => actions.editAccountGroup(id, form)),
    deleteAccount: (id) => watched(sectionAction, () => actions.deleteAccount(id)),
    deleteAccountGroup: (id) => watched(sectionAction, () => actions.deleteAccountGroup(id)),
  };

  return (
    <section
      ref={section}
      aria-labelledby={titleId}
      aria-busy={held}
      className={SETTINGS_SECTION}
    >
      <div className="flex items-center justify-between gap-3">
        <h3 id={titleId} className={LEGEND}>
          {t('accountsSection.title')}
        </h3>
        <label className={`flex items-center gap-2 ${typeClasses['body-sm']} ${stillWhileHeld}`}>
          <input
            type="checkbox"
            disabled={held}
            checked={showEnded}
            onChange={(event) => {
              setShowEnded(event.currentTarget.checked);
            }}
          />
          {t('accountsSection.showEnded')}
        </label>
      </div>
      {moveRefusal === undefined ? null : (
        <p role="alert" className={DANGER_TEXT}>
          {t(`accountsSection.moveRefusals.${moveRefusal}`)}
        </p>
      )}
      <ChartDrag chart={shown} held={held} onMove={move}>
        <div
          className={`${PANEL} flex flex-col gap-4 split:grid split:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] split:grid-rows-[auto_1fr_auto] split:items-start ${typeClasses['body-sm']} ${stillWhileHeld}`}
        >
          {accountTypeSchema.options.map((accountType) => (
            <div
              key={accountType}
              role="group"
              data-type={accountType}
              aria-labelledby={`${bandId}-${accountType}`}
              className={TYPE_PLACEMENT[accountType]}
            >
              <SectionBand
                accountType={accountType}
                id={`${bandId}-${accountType}`}
                held={held}
                open={open}
              />
              <TypeList accountType={accountType} chart={shown} rows={rows} />
              <EndZone accountType={accountType} />
            </div>
          ))}
        </div>
      </ChartDrag>
      <AccountDialog
        dialog={dialog}
        target={target}
        groups={groupsIn(shown)}
        today={today}
        actions={watchedActions}
      />
      <DeleteAccountDialog dialog={deleteDialog} target={deleteTarget} actions={watchedActions} />
    </section>
  );
}
