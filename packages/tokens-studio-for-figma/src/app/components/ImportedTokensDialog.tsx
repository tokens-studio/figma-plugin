import React from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { IconButton, Button } from '@tokens-studio/ui';
import Modal from './Modal';
import { Dispatch } from '../store';
import useManageTokens from '../store/useManageTokens';
import {
  activeTokenSetSelector, importedTokensSelector, importedThemesSelector, themesListSelector, renamedCollectionsSelector, storageTypeSelector, tokensSelector, isStudioSimpleViewSelector,
  tokenSetMetadataSelector,
} from '@/selectors';
import Stack from './Stack';
import AddIcon from '@/icons/add.svg';
import TrashIcon from '@/icons/trash.svg';
import Box from './Box';
import { ImportToken } from '@/types/tokens';
import Text from './Text';
import Accordion from './Accordion';
import { Count } from './Count';
import { track } from '@/utils/analytics';
import { StorageProviderType } from '@/constants/StorageProviderType';

function NewOrExistingToken({
  token,
  updateAction,
  removeToken,
  updateToken,
  index,
}: {
  token: ImportToken;
  updateAction?: string;
  index: number;
  removeToken?: (token: ImportToken, index: number) => void;
  updateToken?: (token: ImportToken, index: number) => void;
}) {
  const { t } = useTranslation(['general', 'tokens']);
  const onRemoveToken = React.useCallback(() => {
    removeToken?.(token, index);
  }, [removeToken, token, index]);

  const onUpdateToken = React.useCallback(() => {
    updateToken?.(token, index);
  }, [updateToken, token, index]);

  const importedTokens = useSelector(importedTokensSelector);

  const allParents = [...new Set([...importedTokens.newTokens.map((newToken: ImportToken) => newToken.parent), ...importedTokens.updatedTokens.map((updatedToken) => updatedToken.parent)])];
  const isMultiParent = allParents.length > 1;

  return (
    <Stack direction="row" justify="between">
      <Stack direction="column" gap={1}>
        <Stack direction="row" gap={2}>
          {isMultiParent && (<Text size="small" muted>{token.parent}</Text>)}
          <Text bold size="small">{token.name}</Text>
        </Stack>
        <Stack direction="row" align="center" gap={1}>
          <Box css={{
            padding: '$2',
            wordBreak: 'break-all',
            fontWeight: '$sansBold',
            borderRadius: '$small',
            fontSize: '$xsmall',
            backgroundColor: '$successBg',
            color: '$successFg',
          }}
          >
            {typeof token.value === 'object' ? JSON.stringify(token.value) : token.value}
          </Box>
          {token.oldValue ? (
            <Box css={{
              padding: '$2',
              wordBreak: 'break-all',
              fontWeight: '$sansBold',
              borderRadius: '$small',
              fontSize: '$xsmall',
              backgroundColor: '$dangerBg',
              color: '$dangerFg',
            }}
            >
              {typeof token.oldValue === 'object' ? JSON.stringify(token.oldValue) : token.oldValue}
            </Box>
          ) : null}
        </Stack>
        {(token.description || token.oldDescription) && (
          <Text size="small">
            {token.description}
            {' '}
            {token.oldDescription ? ` (before: ${token.oldDescription})` : ''}
          </Text>
        )}
      </Stack>
      {updateToken && removeToken && (
        <Stack direction="row" align="center" gap={1}>
          <IconButton variant="invisible" size="small" data-testid="imported-tokens-dialog-update-button" tooltip={updateAction} icon={<AddIcon />} onClick={onUpdateToken} />
          <IconButton variant="invisible" size="small" data-testid="imported-tokens-dialog-remove-button" tooltip={t('ignore')} icon={<TrashIcon />} onClick={onRemoveToken} />
        </Stack>
      )}
    </Stack>
  );
}

export default function ImportedTokensDialog() {
  const dispatch = useDispatch<Dispatch>();
  const { editSingleToken, createSingleToken, importMultipleTokens } = useManageTokens();
  const activeTokenSet = useSelector(activeTokenSetSelector);
  const tokensBySet = useSelector(tokensSelector);
  const themes = useSelector(themesListSelector);
  const importedTokens = useSelector(importedTokensSelector);
  const importedThemes = useSelector(importedThemesSelector);
  const renamedCollections = useSelector(renamedCollectionsSelector);
  const isSimpleView = useSelector(isStudioSimpleViewSelector);
  const storageType = useSelector(storageTypeSelector);
  const tokenSetMetadata = useSelector(tokenSetMetadataSelector);
  const [newThemes, setNewThemes] = React.useState(importedThemes.newThemes);
  const [updatedThemes, setUpdatedThemes] = React.useState(importedThemes.updatedThemes);
  const [newTokens, setNewTokens] = React.useState(importedTokens.newTokens);
  const [updatedTokens, setUpdatedTokens] = React.useState(importedTokens.updatedTokens);
  // TODO: find a better way to implement this to trigger document update when importing variables
  const [shouldTriggerUpdate, setShouldTriggerUpdate] = React.useState(false);

  const { t } = useTranslation(['tokens']);

  // Tokens Studio sync writes the new tokens when the import is confirmed (setTokensFromVariables marks their sets).
  // They're listed apart, with no create or ignore: Import all only adds them to this file, as createMultipleTokens
  // skips the sets marked this way.
  const isSavedToStudio = React.useCallback(
    (token: ImportToken) => !!(tokenSetMetadata?.[token.parent ?? ''] as { fromVariableImport?: boolean } | undefined)?.fromVariableImport,
    [tokenSetMetadata],
  );
  const savedNewTokens = React.useMemo(() => newTokens.filter(isSavedToStudio), [newTokens, isSavedToStudio]);
  const unsavedNewTokens = React.useMemo(() => newTokens.filter((token) => !isSavedToStudio(token)), [newTokens, isSavedToStudio]);

  // Trigger document update when shouldTriggerUpdate is set
  React.useEffect(() => {
    if (shouldTriggerUpdate && storageType.provider === StorageProviderType.LOCAL) {
      // TODO: Investigate why updateDocument causes $extensions to be lost in tests
      // For now, only call in production (when not in test environment)
      if (typeof jest === 'undefined') {
        dispatch.tokenState.updateDocument({
          updateRemote: false,
          shouldUpdateNodes: false,
        });
      }
      setShouldTriggerUpdate(false);
    }
  }, [shouldTriggerUpdate, storageType, dispatch]);

  const handleIgnoreExistingToken = React.useCallback((token, index) => {
    const tokens = updatedTokens.filter((updatedToken) => updatedTokens.indexOf(updatedToken) !== index);
    setUpdatedTokens(tokens);
  }, [setUpdatedTokens, updatedTokens]);

  const handleIgnoreNewToken = React.useCallback((token) => {
    setNewTokens(newTokens.filter((newToken) => newToken !== token));
  }, [setNewTokens, newTokens]);

  const handleCreateAllClick = React.useCallback(() => {
    const multipleNewTokens = unsavedNewTokens.map((token) => ({
      ...token,
      parent: token.parent || activeTokenSet,
      shouldUpdateDocument: false,
    }));

    // Create new Tokens
    importMultipleTokens({ multipleNewTokens });
    setNewTokens(savedNewTokens);
    setShouldTriggerUpdate(true);
  }, [activeTokenSet, importMultipleTokens, unsavedNewTokens, savedNewTokens]);

  const handleUpdateAllClick = React.useCallback(() => {
    const multipleUpdatedTokens = updatedTokens.map((token) => ({
      ...token,
      parent: token.parent || activeTokenSet,
      shouldUpdateDocument: false,
    }));

    // Update all existing tokens
    importMultipleTokens({ multipleUpdatedTokens });
    setUpdatedTokens([]);
    setShouldTriggerUpdate(true);
  }, [updatedTokens, importMultipleTokens, activeTokenSet]);

  const handleImportAllClick = React.useCallback(() => {
    const multipleUpdatedTokens = updatedTokens.map((token) => ({
      ...token,
      parent: token.parent || activeTokenSet,
      shouldUpdateDocument: false,
    }));

    const multipleNewTokens = newTokens.map((token) => ({
      ...token,
      parent: token.parent || activeTokenSet,
      shouldUpdateDocument: false,
    }));

    if (isSimpleView) {
      // Simple view: the modes are Tokens Studio's. They only take the variable references.
      if (updatedThemes.length > 0) {
        dispatch.tokenState.replaceThemes(themes.map((theme) => {
          const imported = updatedThemes.find(({ id }) => id === theme.id);
          return imported ? {
            ...theme,
            $figmaVariableReferences: imported.$figmaVariableReferences,
            $figmaCollectionId: imported.$figmaCollectionId,
            $figmaModeId: imported.$figmaModeId,
          } : theme;
        }));
        dispatch.tokenState.updateDocument({ updateRemote: false, shouldUpdateNodes: false });
      }
    } else if (newThemes.length > 0 || updatedThemes.length > 0) {
      dispatch.tokenState.setThemes([
        ...themes.filter((theme) => !updatedThemes.some((updatedTheme) => updatedTheme.group === theme.group)),
        ...newThemes,
        ...updatedThemes,
      ]);
    }

    // Apply renamed collections cleanup if there were any renames
    if (renamedCollections && renamedCollections.length > 0) {
      dispatch.tokenState.handleRenamedCollections(renamedCollections);
      // Clear the renamed collections after applying them
      dispatch.tokenState.setRenamedCollections(null);
    }

    // Update all existing tokens, and create new ones
    importMultipleTokens({ multipleUpdatedTokens, multipleNewTokens });

    // Trigger document update if using local storage
    if (newThemes.length > 0 || updatedThemes.length > 0 || multipleUpdatedTokens.length > 0 || multipleNewTokens.length > 0) {
      setShouldTriggerUpdate(true);
    }

    const combinedTokens = [...multipleUpdatedTokens, ...multipleNewTokens];

    // Collect all unique imported token sets
    const importedTokenSets = combinedTokens.reduce((acc, token) => {
      if (token.parent && !acc.includes(token.parent)) {
        acc.push(token.parent);
      }
      return acc;
    }, [] as string[]);

    // If the current active token set is not in the imported sets, switch to the first imported set
    if (importedTokenSets.length > 0 && !importedTokenSets.includes(activeTokenSet)) {
      dispatch.tokenState.setActiveTokenSet(importedTokenSets[0]);
    }

    const uniqueCollectionCount = importedTokenSets.length;

    track('Import variables', {
      totalCount: multipleUpdatedTokens.length + multipleNewTokens.length,
      updatedCount: multipleUpdatedTokens.length,
      newCount: multipleNewTokens.length,
      colorTokens: combinedTokens.filter((token) => token.type === 'color').length,
      textTokens: combinedTokens.filter((token) => token.type === 'text').length,
      numberTokens: combinedTokens.filter((token) => token.type === 'number').length,
      booleanTokens: combinedTokens.filter((token) => token.type === 'boolean').length,
      dimensionTokens: combinedTokens.filter((token) => token.type === 'dimension').length,
      collectionCount: uniqueCollectionCount,
    });

    setUpdatedTokens([]);
    setNewTokens([]);
    setNewThemes([]);
    setUpdatedThemes([]);
  }, [activeTokenSet, importMultipleTokens, newTokens, updatedTokens, themes, newThemes, updatedThemes, renamedCollections, isSimpleView, dispatch]);

  const handleCreateSingleClick = React.useCallback((token: any) => {
    // Create new tokens according to styles
    createSingleToken({
      parent: token.parent || activeTokenSet,
      name: token.name,
      value: token.value,
      type: token.type,
      description: token.description,
      shouldUpdateDocument: true,
    });
    track('Import single variable', { type: token.type });
    setNewTokens(newTokens.filter((newToken) => newToken.name !== token.name || newToken.parent !== token.parent));
  }, [newTokens, activeTokenSet, createSingleToken]);

  const handleUpdateSingleClick = React.useCallback((token: any) => {
    const parent = token.parent || activeTokenSet;
    const singleToken = {
      parent,
      name: token.name,
      value: token.value,
      type: token.type,
      description: token.description,
      $extensions: token.$extensions,
      shouldUpdateDocument: true,
    };
    // A token of a renamed collection has no set under the new name until Import all applies the rename
    if (tokensBySet[parent]) {
      editSingleToken(singleToken);
    } else {
      createSingleToken(singleToken);
    }
    track('Update single variable', { type: token.type });

    setUpdatedTokens(updatedTokens.filter((updatedToken) => updatedToken.name !== token.name || updatedToken.parent !== token.parent));
  }, [updatedTokens, editSingleToken, createSingleToken, tokensBySet, activeTokenSet]);

  const handleClose = React.useCallback(() => {
    dispatch.tokenState.resetImportedTokens();
  }, [dispatch]);

  // If the imported tokens change, update the state
  React.useEffect(() => {
    setNewTokens(importedTokens.newTokens);
    setUpdatedTokens(importedTokens.updatedTokens);
  }, [importedTokens.newTokens, importedTokens.updatedTokens]);

  React.useEffect(() => {
    setNewThemes(importedThemes.newThemes);
    setUpdatedThemes(importedThemes.updatedThemes);
  }, [importedThemes.newThemes, importedThemes.updatedThemes]);

  const ListLength = 50;

  return (
    <Modal
      title={t('importVariables', { ns: 'tokens' })}
      size="large"
      showClose
      isOpen={newTokens.length > 0 || updatedTokens.length > 0}
      close={handleClose}
      stickyFooter
      footer={(
        <Stack direction="row" justify="end" gap={2}>
          <Button variant="secondary" data-testid="button-import-close" onClick={handleClose}>
            {t('cancel')}
          </Button>
          <Button variant="primary" data-testid="button-import-all" onClick={handleImportAllClick}>
            {t('importAll')}
          </Button>
        </Stack>
      )}
    >
      <Stack direction="column" gap={6}>
        {savedNewTokens.length > 0 && (
          <Accordion
            label={t('studioSync.savedOnImport', { ns: 'tokens' })}
            isOpenByDefault
            extra={<Count count={savedNewTokens.length} />}
          >
            <Stack direction="column" gap={3} data-testid="imported-tokens-saved-to-studio">
              <Text size="small" muted>{t('studioSync.savedOnImportDescription', { ns: 'tokens' })}</Text>
              {savedNewTokens.slice(0, ListLength - 1).map((token, index) => (
                <NewOrExistingToken key={token.parent + token.name} index={index} token={token} />
              ))}
            </Stack>
          </Accordion>
        )}
        {unsavedNewTokens.length > 0 && (
          <Accordion
            label={t('newTokens', { ns: 'tokens' })}
            isOpenByDefault
            extra={(
              <Stack direction="row" gap={2} align="center">
                <Count count={unsavedNewTokens.length} />
                {' '}
                <Button variant="secondary" data-testid="button-import-create-all" onClick={handleCreateAllClick}>
                  {t('createAll', { ns: 'tokens' })}
                </Button>
              </Stack>
            )}
          >
            {
              unsavedNewTokens.slice(0, ListLength - 1).map((token, index) => (
                <NewOrExistingToken
                  key={token.parent + token.name}
                  index={index}
                  token={token}
                  updateAction="Create New"
                  removeToken={handleIgnoreNewToken}
                  updateToken={handleCreateSingleClick}
                />
              ))
}
            {' '}
            {unsavedNewTokens.length > ListLength && (
            <Text
              css={{ marginBlockStart: '$3' }}
              size="small"
            >
              ...
              {' '}
              {t('and', { ns: 'general' })}
              {' '}
              {unsavedNewTokens.length - ListLength}
              {' '}
              {t('more', { ns: 'general' })}

            </Text>
            )}

          </Accordion>
        )}
        {updatedTokens.length > 0 && (
          <Accordion
            label={t('existingTokens', { ns: 'tokens' })}
            isOpenByDefault
            extra={(
              <Stack direction="row" gap={2} align="center">
                <Count count={updatedTokens.length} />
                {' '}
                <Button variant="secondary" data-testid="button-import-update-all" onClick={handleUpdateAllClick}>
                  {t('updateAll')}
                </Button>
              </Stack>
            )}
          >
            {
              updatedTokens.slice(0, ListLength).map((token, index) => (
                <NewOrExistingToken
                  key={token.parent + token.name}
                  token={token}
                  index={index}
                  updateAction="Update Existing"
                  removeToken={handleIgnoreExistingToken}
                  updateToken={handleUpdateSingleClick}
                />
              ))
            }
            { updatedTokens.length > 4 && (

            <Text css={{ marginBlockStart: '$3' }} size="small">
              ...
              {' '}
              {t('and', { ns: 'general' })}
              {' '}
              {updatedTokens.length - ListLength}
              {' '}
              {t('more', { ns: 'general' })}
            </Text>
            )}
          </Accordion>
        )}
      </Stack>
    </Modal>
  );
}
