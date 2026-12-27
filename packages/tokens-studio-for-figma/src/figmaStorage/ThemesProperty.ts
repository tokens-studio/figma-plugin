import { decodeThemes, encodeDocumentPart } from './documentCodec';
import { FigmaStorageProperty, FigmaStorageType } from './FigmaStorageProperty';
import { SharedPluginDataKeys } from '@/constants/SharedPluginDataKeys';
import { SharedPluginDataNamespaces } from '@/constants/SharedPluginDataNamespaces';
import { ThemeObjectsList } from '@/types';

export const ThemesProperty = new FigmaStorageProperty<ThemeObjectsList>(
  FigmaStorageType.SHARED_PLUGIN_DATA,
  `${SharedPluginDataNamespaces.TOKENS}/${SharedPluginDataKeys.tokens.themes}`,
  encodeDocumentPart,
  decodeThemes,
);
