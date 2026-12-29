import { CHUNKED_KEYS } from './chunkedKeys';
import { getUTF8StringSize } from '@/utils/getUTF8StringSize';
import { splitIntoChunks } from '@/utils/splitIntoChunks';

// Maximum size for a single chunk in UTF-8 bytes (95KB, safely under Figma's limit of 100KB per entry, which includes the key)
const MAX_CHUNK_SIZE = 95 * 1024; // 95KB

// Metadata suffix for storing information about chunked data
const METADATA_SUFFIX = '_meta';

// Chunk suffix prefix for chunk keys
const CHUNK_SUFFIX_PREFIX = '_chunk_';

/**
 * Metadata structure for chunked data
 */
type ChunkedDataMetadata = {
  type: 'single' | 'chunked';
  count?: number;
};

function parseChunkMetadata(metaValue: string | null | undefined): ChunkedDataMetadata | null {
  if (!metaValue) {
    return null;
  }
  try {
    return JSON.parse(metaValue) as ChunkedDataMetadata;
  } catch (err) {
    return null;
  }
}

type Entry = [key: string, value: string];

/**
 * Writes the entries in order. If Figma rejects one of them, the entries written so far get their previous
 * values back, so a failed save never replaces part of the last successful one.
 */
function writeAllOrNothing(node: BaseNode, namespace: string, entries: Entry[]) {
  const replaced: Entry[] = [];
  try {
    entries.forEach(([key, value]) => {
      const previousValue = node.getSharedPluginData(namespace, key) ?? '';
      node.setSharedPluginData(namespace, key, value);
      replaced.push([key, previousValue]);
    });
  } catch (err) {
    replaced.reverse().forEach(([key, previousValue]) => {
      try {
        node.setSharedPluginData(namespace, key, previousValue);
      } catch (restoreError) {
        // Keep restoring the other entries. The caller gets the original error.
        console.error(`Could not restore ${key}`, restoreError);
      }
    });
    throw err;
  }
}

/**
 * Writes data to Figma's shared plugin data, automatically chunking if needed
 * @param namespace The namespace to write to
 * @param key The key to write to
 * @param value The value to write
 * @param node The node to write to (defaults to figma.root)
 * @returns Promise that resolves when the write is complete
 */
export async function writeSharedPluginData(
  namespace: string,
  key: string,
  value: string | null,
  node: BaseNode = figma.root,
): Promise<void> {
  if (!node) {
    return;
  }

  if (value && !CHUNKED_KEYS.includes(key)) {
    node.setSharedPluginData(namespace, key, value);
    return;
  }

  const metaKey = `${key}${METADATA_SUFFIX}`;
  const chunkKey = (index: number) => `${key}${CHUNK_SUFFIX_PREFIX}${index}`;

  const previousMeta = parseChunkMetadata(node.getSharedPluginData(namespace, metaKey));
  const previousChunkCount = previousMeta?.type === 'chunked' ? previousMeta.count ?? 0 : 0;
  // Clears the chunks that this save does not use, also those that the metadata does not name: up to 2.13.5 they were never cleared
  const clearChunksFrom = (start: number): Entry[] => {
    const entries: Entry[] = [];
    for (let i = start; i < previousChunkCount || node.getSharedPluginData(namespace, chunkKey(i)); i += 1) {
      entries.push([chunkKey(i), '']);
    }
    return entries;
  };

  if (!value) {
    writeAllOrNothing(node, namespace, [[key, ''], [metaKey, ''], ...clearChunksFrom(0)]);
    return;
  }

  // Data goes before the metadata that points to it
  if (getUTF8StringSize(value) <= MAX_CHUNK_SIZE) {
    writeAllOrNothing(node, namespace, [
      [key, value],
      [metaKey, JSON.stringify({ type: 'single' })],
      ...clearChunksFrom(0),
    ]);
    return;
  }

  const chunks = splitIntoChunks(value, MAX_CHUNK_SIZE);
  writeAllOrNothing(node, namespace, [
    ...chunks.map((chunk, i): Entry => [chunkKey(i), chunk]),
    [metaKey, JSON.stringify({ type: 'chunked', count: chunks.length })],
    // readSharedPluginData relies on the main key being empty after a complete chunked save
    [key, ''],
    ...clearChunksFrom(chunks.length),
  ]);
}
