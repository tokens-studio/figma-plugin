import { compressToUTF16, decompressFromUTF16 } from 'lz-string';
import type { TokenSets, DocumentGroups } from '@/core/formats/document';
import type { ThemeObjectsList } from '@/types';

// The existing isCompressed key is the version discriminator. Keep the payload
// byte-compatible so older plugins can still read a document after an edit.
export function encodeDocumentPart(value: TokenSets | ThemeObjectsList | DocumentGroups) {
  return compressToUTF16(JSON.stringify(value));
}

// Leave parse errors to readSharedPluginData, which can recover a prior chunked save.
function decode(value: string, compressed: boolean) {
  return JSON.parse(compressed ? decompressFromUTF16(value) : value);
}

export function decodeValues(value: string, compressed = false): TokenSets {
  return decode(value, compressed);
}

export function decodeGroups(value: string): DocumentGroups {
  return decode(value, true);
}

export function decodeThemes(value: string, compressed = false): ThemeObjectsList {
  const themes = decode(value, compressed);
  return compressed || Array.isArray(themes) ? themes : [];
}
