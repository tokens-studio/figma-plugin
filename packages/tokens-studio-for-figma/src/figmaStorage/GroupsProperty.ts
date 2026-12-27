import type { DocumentSettings } from '@/core/formats/document';
import { decodeGroups, encodeDocumentPart } from './documentCodec';
import { FigmaStorageProperty, FigmaStorageType } from './FigmaStorageProperty';
import { SharedPluginDataKeys } from '@/constants/SharedPluginDataKeys';
import { SharedPluginDataNamespaces } from '@/constants/SharedPluginDataNamespaces';

// Optional sidecar. Older versions can still read the original values and themes.
export const GroupsProperty = new FigmaStorageProperty<DocumentSettings>(
  FigmaStorageType.SHARED_PLUGIN_DATA,
  `${SharedPluginDataNamespaces.TOKENS}/${SharedPluginDataKeys.tokens.groups}`,
  encodeDocumentPart,
  decodeGroups,
);
