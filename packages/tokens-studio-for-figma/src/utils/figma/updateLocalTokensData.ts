import { isEqual } from '@/utils/isEqual';
import type { FigmaStorageProperty } from '@/figmaStorage/FigmaStorageProperty';
import { documentSettings, DocumentSettings } from '@/core/formats/document';
import pjs from '../../../package.json';
import { ThemeObjectsList, UsedTokenSetsMap } from '@/types';
import { AnyTokenList } from '@/types/tokens';
import {
  ActiveThemeProperty,
  ThemesProperty, TokenFormatProperty, UpdatedAtProperty, UsedTokenSetProperty, ValuesProperty, VersionProperty, IsCompressedProperty,
} from '@/figmaStorage';
import { CollapsedTokenSetsProperty } from '@/figmaStorage/CollapsedTokenSetsProperty';
import { TokenFormatOptions } from '@/plugin/TokenFormatStoreClass';
import { StorageProviderType } from '@/types/StorageType';
import { ClientStorageProperty } from '@/figmaStorage/ClientStorageProperty';
import { getFileKey } from '../../plugin/helpers';
import { GroupsProperty } from '@/figmaStorage/GroupsProperty';
import { encodeDocumentPart } from '@/figmaStorage/documentCodec';

type Payload = {
  groups?: DocumentSettings['groups'];
  formats?: DocumentSettings['formats'];
  tokens: Record<string, AnyTokenList>
  themes: ThemeObjectsList
  compressedTokens: string
  compressedThemes: string
  usedTokenSets: UsedTokenSetsMap
  activeTheme: Record<string, string>
  updatedAt: string
  checkForChanges: boolean
  collapsedTokenSets: string[]
  tokenFormat: TokenFormatOptions
  storageProvider: StorageProviderType
  storageSize: number
};

async function writeChanged<T>(property: FigmaStorageProperty<T>, value: T) {
  if (isEqual(await property.read(), value)) return false;
  await property.write(value);
  return true;
}

export async function updateLocalTokensData(payload: Payload) {
  const settings = documentSettings(payload);
  const sidecar = Object.keys(settings).length ? settings : null;
  let changed = false;
  if (payload.storageProvider === StorageProviderType.LOCAL) {
    // The existing compression flag is the format version for BOTH payloads.
    // A save also repairs plain data left by an interrupted legacy write.
    const compressed = !!await IsCompressedProperty.read();
    const [themes, tokens, groups] = await Promise.all([
      ThemesProperty.read(figma.root, compressed), ValuesProperty.read(figma.root, compressed), GroupsProperty.read(),
    ]);
    const themesChanged = !isEqual(themes, payload.themes);
    const valuesChanged = !isEqual(tokens, payload.tokens);
    if (!compressed || themesChanged || valuesChanged) {
      if (!compressed || themesChanged) await ThemesProperty.write(payload.themes);
      if (!compressed || valuesChanged) await ValuesProperty.write(payload.tokens);
      if (!compressed) await IsCompressedProperty.write(true);
      changed = true;
    }
    if (!isEqual(sidecar, groups)) {
      await GroupsProperty.write(sidecar);
      changed = true;
    }
  } else {
    const fileKey = await getFileKey();
    // Keep unsaved group edits in the same private cache as remote token values.
    if (sidecar || await ClientStorageProperty.read(`${fileKey}/tokens/groups`)) {
      await ClientStorageProperty.write('groups', fileKey, sidecar ? encodeDocumentPart(sidecar) : '');
    }
    await ClientStorageProperty.write('themes', fileKey, payload.compressedThemes);
    await ClientStorageProperty.write('values', fileKey, payload.compressedTokens);
    await ClientStorageProperty.write('checkForChanges', fileKey, payload.checkForChanges as unknown as string);
    changed = true;
  }
  const setsChanged = await writeChanged(UsedTokenSetProperty, payload.usedTokenSets);
  const themeChanged = await writeChanged(ActiveThemeProperty, payload.activeTheme);
  const collapsedChanged = await writeChanged(CollapsedTokenSetsProperty, payload.collapsedTokenSets);
  const formatChanged = await writeChanged(TokenFormatProperty, payload.tokenFormat);
  if (changed || setsChanged || themeChanged || collapsedChanged || formatChanged) {
    await writeChanged(VersionProperty, pjs.version);
    await UpdatedAtProperty.write(payload.updatedAt);
  }
}
