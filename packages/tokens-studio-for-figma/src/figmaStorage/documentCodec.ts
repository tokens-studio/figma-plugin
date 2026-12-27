import z from 'zod';
import { compressToUTF16, decompressFromUTF16 } from 'lz-string';
import { TokenFormatOptions } from '@/core/formats/keys';
import type { TokenSets, DocumentSettings } from '@/core/formats/document';
import type { ThemeObjectsList } from '@/types';

// The existing isCompressed key is the version discriminator. Keep the payload
// byte-compatible so older plugins can still read a document after an edit.
export function encodeDocumentPart(value: TokenSets | ThemeObjectsList | DocumentSettings) {
  return compressToUTF16(JSON.stringify(value));
}

// Leave parse errors to readSharedPluginData, which can recover a prior chunked save.
function decode(value: string, compressed: boolean) {
  return JSON.parse(compressed ? decompressFromUTF16(value) : value);
}

export function decodeValues(value: string, compressed = false): TokenSets {
  return decode(value, compressed);
}

const groups = z.record(z.array(z.object({ path: z.string(), fields: z.record(z.unknown()) })));
const settings = z.object({
  groups: groups.optional(),
  formats: z.record(z.nativeEnum(TokenFormatOptions)).optional(),
}).strict();

// The first sidecar stored the group map directly. Only accept recognized
// settings so an unexpected property cannot replace a document field.
export function readSettings(value: unknown): DocumentSettings {
  if (!value) return {};
  const result = settings.safeParse(value);
  if (result.success) return result.data;
  const previous = groups.safeParse(value);
  return previous.success ? { groups: previous.data } : {};
}

export function decodeGroups(value: string): DocumentSettings {
  return readSettings(decode(value, true));
}

export function decodeThemes(value: string, compressed = false): ThemeObjectsList {
  const themes = decode(value, compressed);
  return compressed || Array.isArray(themes) ? themes : [];
}
