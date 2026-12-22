import React, {
  useCallback, useEffect, useMemo, useState,
} from 'react';
import { useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import {
  Button, Label, Stack, TextInput,
} from '@tokens-studio/ui';
import IconAdd from '@/icons/add.svg';
import Modal from './Modal';
import { editProhibitedSelector, studioSimpleWritePendingSelector } from '@/selectors';
import type { StudioSimpleView } from '@/types/StudioSimpleView';
import { findCollectionByFolder, findModeBySetName } from '@/utils/tokensStudio/simpleView';
import {
  addSimpleCollection, addSimpleMode, renameSimpleCollection, renameSimpleMode,
} from '@/app/store/providers/tokens-studio/simpleViewActions';

type Props = {
  simpleView: StudioSimpleView;
  /** A set or folder of the tree to rename, or null. */
  renamePath: string | null;
  onCloseRename: () => void;
  /** A collection's folder to add a mode to (from its "+" in the tree), or null. */
  addModePath: string | null;
  onCloseAddMode: () => void;
};

/**
 * The set tree's actions for a Tokens Studio project in Simple view, where Studio keeps one set per mode:
 * "Add collection" instead of "New set", a collection folder's "+" adds a mode, and renaming a set or folder
 * renames its mode or collection.
 */
export function SimpleViewSetActions({
  simpleView, renamePath, onCloseRename, addModePath, onCloseAddMode,
}: Props) {
  const { t } = useTranslation(['tokens']);
  const editProhibited = useSelector(editProhibitedSelector);
  // While a write and the pull after it run, adds and renames wait: they would act on the sets before it.
  const writePending = useSelector(studioSimpleWritePendingSelector);
  const [addingCollection, setAddingCollection] = useState(false);
  const [name, setName] = useState('');

  const renameTarget = useMemo(() => {
    if (!renamePath) return null;
    const match = findModeBySetName(simpleView, renamePath);
    if (match) return { kind: 'mode' as const, mode: match.mode };
    const collection = findCollectionByFolder(simpleView, renamePath);
    if (collection) return { kind: 'collection' as const, collection };
    return null;
  }, [renamePath, simpleView]);

  const addModeCollection = useMemo(
    () => (addModePath ? findCollectionByFolder(simpleView, addModePath) ?? null : null),
    [addModePath, simpleView],
  );

  // Each pull, rebuild or confirmed write stores a new Simple view object, so the targets above are new objects too.
  // The name is reset only when a dialog opens for another collection or mode, which their ids tell apart.
  const addModeKey = addModeCollection ? `collection:${addModeCollection.id}` : null;
  let renameKey: string | null = null;
  if (renameTarget?.kind === 'mode') renameKey = `mode:${renameTarget.mode.id}`;
  if (renameTarget?.kind === 'collection') renameKey = `collection:${renameTarget.collection.id}`;
  const renameStartName = renameTarget?.kind === 'mode' ? renameTarget.mode.name : renameTarget?.collection.name;

  useEffect(() => {
    if (addModeKey) setName('');
  }, [addModeKey]);

  useEffect(() => {
    if (renameKey) setName(renameStartName ?? '');
    // Only a new target resets the name: a new name for the same target (from a pull) must not wipe the input.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [renameKey]);

  const handleChangeName = useCallback((event: React.ChangeEvent<HTMLInputElement>) => setName(event.target.value), []);
  const openAddCollection = useCallback(() => {
    setName('');
    setAddingCollection(true);
  }, []);
  const closeAdding = useCallback(() => {
    setAddingCollection(false);
    onCloseAddMode();
  }, [onCloseAddMode]);

  const handleAddSubmit = useCallback((event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || writePending) return;
    if (addModeCollection) {
      addSimpleMode(addModeCollection, trimmed);
    } else {
      addSimpleCollection(trimmed);
    }
    closeAdding();
  }, [addModeCollection, closeAdding, name, writePending]);

  const handleRenameSubmit = useCallback((event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (writePending) return;
    if (renameTarget?.kind === 'mode' && trimmed && trimmed !== renameTarget.mode.name) {
      renameSimpleMode(renameTarget.mode, trimmed);
    } else if (renameTarget?.kind === 'collection' && trimmed && trimmed !== renameTarget.collection.name) {
      renameSimpleCollection(renameTarget.collection, trimmed);
    }
    onCloseRename();
  }, [name, onCloseRename, renameTarget, writePending]);

  let renameTitle = '';
  if (renameTarget?.kind === 'mode') renameTitle = t('simpleView.renameModeTitle', { name: renameTarget.mode.name });
  if (renameTarget?.kind === 'collection') renameTitle = t('simpleView.renameCollectionTitle', { name: renameTarget.collection.name });

  return (
    <>
      <Stack direction="column" css={{ padding: '$3' }} gap={2}>
        <Button
          icon={<IconAdd />}
          size="small"
          data-testid="button-simple-add-collection"
          type="button"
          disabled={editProhibited || writePending}
          onClick={openAddCollection}
          css={{ justifyContent: 'center' }}
        >
          {t('simpleView.addCollection')}
        </Button>
      </Stack>
      <Modal
        title={addModeCollection ? t('simpleView.addModeTo', { name: addModeCollection.name }) : t('simpleView.addCollection')}
        isOpen={addingCollection || !!addModeCollection}
        close={closeAdding}
      >
        <form onSubmit={handleAddSubmit}>
          <Stack direction="column" gap={4}>
            <Stack direction="column" gap={2}>
              <Label htmlFor="simple-set-name">{addModeCollection ? t('simpleView.modeName') : t('simpleView.collectionName')}</Label>
              <TextInput
                autoFocus
                id="simple-set-name"
                value={name}
                onChange={handleChangeName}
                type="text"
                required
                data-testid="simple-add-name-input"
              />
            </Stack>
            <Stack direction="row" gap={4} justify="end">
              <Button variant="secondary" onClick={closeAdding}>{t('cancel')}</Button>
              <Button data-testid="simple-add-submit" type="submit" variant="primary" disabled={!name.trim() || writePending}>{t('create')}</Button>
            </Stack>
          </Stack>
        </form>
      </Modal>
      <Modal title={renameTitle} isOpen={!!renameTarget} close={onCloseRename}>
        <form onSubmit={handleRenameSubmit}>
          <Stack direction="column" gap={4}>
            <Stack direction="column" gap={2}>
              <Label htmlFor="simple-rename-name">{renameTarget?.kind === 'mode' ? t('simpleView.modeName') : t('simpleView.collectionName')}</Label>
              <TextInput
                autoFocus
                id="simple-rename-name"
                value={name}
                onChange={handleChangeName}
                type="text"
                required
                data-testid="simple-rename-input"
              />
            </Stack>
            <Stack direction="row" gap={4} justify="end">
              <Button variant="secondary" onClick={onCloseRename}>{t('cancel')}</Button>
              <Button type="submit" variant="primary" disabled={!name.trim() || writePending} data-testid="simple-rename-submit">{t('change')}</Button>
            </Stack>
          </Stack>
        </form>
      </Modal>
    </>
  );
}
