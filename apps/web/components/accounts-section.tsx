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
  type DomainErrorCode,
  type MoveChartNodeInput,
} from '@repo/contracts';
import { ArchiveBoxIcon, PANEL, PencilIcon, PlusIcon, TrashIcon } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import { useId, useOptimistic, useState, useTransition, type ReactNode } from 'react';
import {
  AccountDialog,
  type ChartActions,
  type ChartChange,
  type AccountDialogTarget,
} from './account-dialog';
import { PanelIconButton } from './help-tip';
import { branchesOf, shownInSection, type Branch, type SectionFilter } from './chart-tree';
import { ChartDrag, ChartList, ChartRow, EndZone, GroupHeading, useRowReveal } from './chart-drag';
import { useBrowserToday } from './use-browser-today';
import {
  DeleteAccountDialog,
  type ChartDeletions,
  type DeleteAccountTarget,
} from './delete-account-dialog';
import { LEGEND, ROW_ICON_BUTTON, SETTINGS_SECTION } from './control-classes';
import { useModalDialog } from './use-modal-dialog';
import { DANGER_TEXT } from './text-classes';
import { GroupFolder, TreeBranch } from './tree-branch';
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

type RowActions = {
  readonly held: boolean;
  readonly groupName?: string;
  readonly onAdd?: (opener: HTMLElement) => void;
  readonly onEdit: (opener: HTMLElement) => void;
  readonly onDelete: (opener: HTMLElement) => void;
};

const startsLater = (account: AccountOutput, today: string | undefined): boolean =>
  today !== undefined && account.activeFrom > today;

const BAND_BUTTON = 'text-accent-text-hover hover:underline';

const UNMOVED: ChartChange = { outcome: 'rejected', code: 'DEPENDENCY_UNAVAILABLE' };

function RowIconButton({
  held,
  label,
  onPress,
  children,
}: {
  readonly held: boolean;
  readonly label: string;
  readonly onPress: (opener: HTMLElement) => void;
  readonly children: ReactNode;
}): ReactNode {
  return (
    <button
      type="button"
      disabled={held}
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

function RowButtons({ held, onEdit, onDelete }: RowActions): ReactNode {
  const t = useTranslations();
  const { actions } = useRowReveal();
  return (
    <span className={`ml-auto flex shrink-0 items-center gap-2 ${actions}`}>
      <RowIconButton held={held} label={t('accountsSection.edit')} onPress={onEdit}>
        <PencilIcon />
      </RowIconButton>
      <RowIconButton held={held} label={t('accountsSection.delete')} onPress={onDelete}>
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
          <span className={`flex min-w-0 flex-1 items-center gap-2 py-1.5 ${frame}`}>
            {grip}
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="relative wrap-anywhere">
                <span className={ended ? 'text-text-muted' : undefined}>{account.name}</span>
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
              </span>
              <Description text={account.description} />
            </span>
            <RowButtons {...actions} />
          </span>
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
          disabled={held}
          aria-label={t('accountsSection.addAccount')}
          onClick={(event) => {
            open({ kind: 'account', accountType, editing: undefined }, event.currentTarget);
          }}
          className={BAND_BUTTON}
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
  const [shown, showMove] = useOptimistic<readonly ChartNodeOutput[], MoveChartNodeInput>(
    chart,
    movedInChart,
  );
  const [held, startMove] = useTransition();
  const [moveRefusal, setMoveRefusal] = useState<DomainErrorCode>();

  const open: Open = (next, opener) => {
    setTarget(next);
    dialog.show(opener);
  };

  const openDelete: OpenDelete = (next, opener) => {
    setDeleteTarget(next);
    deleteDialog.show(opener);
  };

  const move = (input: MoveChartNodeInput): void => {
    setMoveRefusal(undefined);
    startMove(async () => {
      showMove(input);
      const change = await actions.moveChartNode(input).then(
        (moved) => moved,
        () => UNMOVED,
      );
      if (change.outcome === 'rejected') {
        setMoveRefusal(change.code);
      }
    });
  };

  const rows: Rows = { today, held, showEnded, open, openDelete };
  const stillWhileHeld = held ? 'opacity-60' : '';

  return (
    <section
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
        actions={actions}
      />
      <DeleteAccountDialog dialog={deleteDialog} target={deleteTarget} actions={actions} />
    </section>
  );
}
