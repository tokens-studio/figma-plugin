import React, { useCallback } from 'react';
import { useDispatch, useSelector, useStore } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { Heading, ContextMenu } from '@tokens-studio/ui';
import Stack from '../Stack';
import useManageTokens from '../../store/useManageTokens';
import {
  activeTokenSetReadOnlySelector,
  editProhibitedSelector,
  activeTokenSetSelector,
} from '@/selectors';
import { IconCollapseArrow, IconExpandArrow, IconAdd } from '@/icons';
import {
  StyledTokenGroupHeading,
  StyledTokenGroupAddIcon,
  StyledTokenGroupHeadingCollapsable,
} from './StyledTokenGroupHeading';
import { Dispatch, RootState } from '../../store';
import { collapsedTokensSelector } from '@/selectors/collapsedTokensSelector';
import { ShowNewFormOptions } from '@/types';
import useTokens from '../../store/useTokens';
import RenameTokenGroupModal from '../modals/RenameTokenGroupModal';
import DuplicateTokenGroupModal from '../modals/DuplicateTokenGroupModal';
import { useGenerateDocumentation } from '@/app/hooks/useGenerateDocumentation';
import ProBadge from '../ProBadge';

export type Props = {
  id: string;
  label: string;
  path: string;
  type: string;
  showNewForm: (opts: ShowNewFormOptions) => void;
};

type MenuItemsProps = {
  canEdit: boolean;
  path: string;
  type: string;
  onRename: () => void;
  onDuplicate: () => void;
  onGenerateDocumentation: () => void;
};

// Only mounted while the context menu is open, so useManageTokens() (which subscribes to useTokens
// and useConfirm) is not paid by every group heading on every store update.
function TokenGroupHeadingMenuItems({
  canEdit,
  path,
  type,
  onRename,
  onDuplicate,
  onGenerateDocumentation,
}: MenuItemsProps) {
  const { t } = useTranslation(['tokens']);
  const { deleteGroup } = useManageTokens();

  const handleDelete = React.useCallback(() => {
    deleteGroup(path, type);
  }, [deleteGroup, path, type]);

  return (
    <>
      <ContextMenu.Item disabled={!canEdit} onSelect={onRename}>
        {t('rename')}
      </ContextMenu.Item>
      <ContextMenu.Item disabled={!canEdit} onSelect={onDuplicate}>
        {t('duplicate')}
      </ContextMenu.Item>
      <ContextMenu.Item disabled={!canEdit} onSelect={handleDelete}>
        {t('delete')}
      </ContextMenu.Item>
      <ContextMenu.Separator />
      <ContextMenu.Item onSelect={onGenerateDocumentation}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            width: '100%',
          }}
        >
          {t('generateDocumentation')}
          <ProBadge compact campaign="tokengroup-context-menu" />
        </div>
      </ContextMenu.Item>
    </>
  );
}

type RenameModalContainerProps = {
  path: string;
  type: string;
  newName: string;
  onClose: () => void;
  onNewNameChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
};

function RenameTokenGroupModalContainer({
  path,
  type,
  newName,
  onClose,
  onNewNameChange,
}: RenameModalContainerProps) {
  const { renameGroup } = useManageTokens();
  const { remapTokensInGroup } = useTokens();

  const handleRenameTokenGroupSubmit = React.useCallback(
    async (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const tokensToRename = await renameGroup(path, newName, type);
      await remapTokensInGroup({
        oldGroupName: `${path}.`,
        newGroupName: `${newName}.`,
        type,
        tokensToRename,
      });
      onClose();
    },
    [newName, path, renameGroup, type, remapTokensInGroup, onClose],
  );

  return (
    <RenameTokenGroupModal
      isOpen
      newName={newName}
      oldName={path}
      onClose={onClose}
      handleRenameTokenGroupSubmit={handleRenameTokenGroupSubmit}
      handleNewTokenGroupNameChange={onNewNameChange}
      type={type}
    />
  );
}

function TokenGroupGenerateDocModals({ path, onClose }: { path: string; onClose: () => void }) {
  const activeTokenSet = useSelector(activeTokenSetSelector);
  const { handleGenerateDocumentation, modals } = useGenerateDocumentation({
    initialTokenSet: activeTokenSet,
    initialStartsWith: path,
    source: 'tokengroup-context-menu',
    onClose,
  });

  React.useEffect(() => {
    handleGenerateDocumentation();
    // Trigger once on mount when the user selects Generate Documentation from the context menu
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return modals;
}

const TokenGroupHeadingComponent = ({
  label, path, id, type, showNewForm,
}: Props) => {
  const { t } = useTranslation(['tokens']);
  const editProhibited = useSelector(editProhibitedSelector);
  const activeTokenSetReadOnly = useSelector(activeTokenSetReadOnlySelector);
  const isCollapsed = useSelector((state: RootState) => collapsedTokensSelector(state).includes(path));
  const [newTokenGroupName, setNewTokenGroupName] = React.useState<string>(path);
  const [showRenameTokenGroupModal, setShowRenameTokenGroupModal] = React.useState<boolean>(false);
  const [showDuplicateTokenGroupModal, setShowDuplicateTokenGroupModal] = React.useState<boolean>(false);
  const [showGenerateDoc, setShowGenerateDoc] = React.useState<boolean>(false);
  const dispatch = useDispatch<Dispatch>();
  const store = useStore<RootState>();

  const canEdit = !editProhibited && !activeTokenSetReadOnly;

  const handleRename = React.useCallback(() => {
    setNewTokenGroupName(path);
    setShowRenameTokenGroupModal(true);
  }, [path]);

  const handleNewTokenGroupNameChange = React.useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setNewTokenGroupName(e.target.value);
  }, []);

  const handleRenameTokenGroupModalClose = React.useCallback(() => {
    setShowRenameTokenGroupModal(false);
  }, []);

  const handleDuplicateTokenGroupModalClose = React.useCallback(() => {
    setShowDuplicateTokenGroupModal(false);
  }, []);

  const handleDuplicate = React.useCallback(() => {
    setNewTokenGroupName(`${path}-copy`);
    setShowDuplicateTokenGroupModal(true);
  }, [path]);

  const handleGenerateDocumentation = React.useCallback(() => {
    setShowGenerateDoc(true);
  }, []);

  const handleCloseGenerateDoc = React.useCallback(() => {
    setShowGenerateDoc(false);
  }, []);

  const handleToggleCollapsed = useCallback(() => {
    const collapsed = collapsedTokensSelector(store.getState());
    dispatch.tokenState.setCollapsedTokens(
      collapsed.includes(path) ? collapsed.filter((s) => s !== path) : [...collapsed, path],
    );
  }, [store, dispatch.tokenState, path]);

  const handleShowNewForm = useCallback(() => showNewForm({ name: `${path}.` }), [path, showNewForm]);

  return (
    <>
      <StyledTokenGroupHeading>
        <StyledTokenGroupHeadingCollapsable
          collapsed={isCollapsed}
          data-testid={`tokenlisting-group-${path}`}
          type="button"
        >
          <ContextMenu>
            <ContextMenu.Trigger data-testid={`group-heading-${path}-${label}-${id}`} onClick={handleToggleCollapsed}>
              <Stack direction="row" gap={2} align="center" css={{ color: '$fgMuted' }}>
                {isCollapsed ? <IconCollapseArrow /> : <IconExpandArrow />}
                <Heading muted size="small">
                  {label}
                </Heading>
              </Stack>
            </ContextMenu.Trigger>
            <ContextMenu.Portal>
              <ContextMenu.Content>
                <TokenGroupHeadingMenuItems
                  canEdit={canEdit}
                  path={path}
                  type={type}
                  onRename={handleRename}
                  onDuplicate={handleDuplicate}
                  onGenerateDocumentation={handleGenerateDocumentation}
                />
              </ContextMenu.Content>
            </ContextMenu.Portal>
          </ContextMenu>
        </StyledTokenGroupHeadingCollapsable>

        {showRenameTokenGroupModal && (
          <RenameTokenGroupModalContainer
            path={path}
            type={type}
            newName={newTokenGroupName}
            onClose={handleRenameTokenGroupModalClose}
            onNewNameChange={handleNewTokenGroupNameChange}
          />
        )}

        {showDuplicateTokenGroupModal && (
          <DuplicateTokenGroupModal
            isOpen
            type={type}
            newName={newTokenGroupName}
            oldName={path}
            onClose={handleDuplicateTokenGroupModalClose}
            handleNewTokenGroupNameChange={handleNewTokenGroupNameChange}
          />
        )}

        <StyledTokenGroupAddIcon
          icon={<IconAdd />}
          tooltip={t('addNew', { ns: 'tokens' })}
          tooltipSide="left"
          onClick={handleShowNewForm}
          disabled={!canEdit}
          data-testid="button-add-new-token-in-group"
          size="small"
          variant="invisible"
        />
      </StyledTokenGroupHeading>
      {showGenerateDoc && (
        <TokenGroupGenerateDocModals path={path} onClose={handleCloseGenerateDoc} />
      )}
    </>
  );
};

export const TokenGroupHeading = React.memo(TokenGroupHeadingComponent);
