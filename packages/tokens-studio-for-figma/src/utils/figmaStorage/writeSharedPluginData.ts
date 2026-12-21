import { getUTF8StringSize } from '@/utils/getUTF8StringSize';
import { splitIntoChunks } from '@/utils/splitIntoChunks';

// Maximum size for a single chunk in UTF-8 bytes (95KB = 97,280 bytes, safely under Figma's 100,000-byte UTF-8 per-entry limit)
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
  if (!value) {
    const metaKey = `${key}${METADATA_SUFFIX}`;
    // Read existing metadata BEFORE clearing it so stale chunks can be removed
    const previousMeta = parseChunkMetadata(node?.getSharedPluginData(namespace, metaKey));

    // If value is null, clear the data
    node?.setSharedPluginData(namespace, key, '');

    // Also clear metadata and any chunks
    node?.setSharedPluginData(namespace, metaKey, '');

    if (previousMeta?.type === 'chunked' && previousMeta.count) {
      // Clear all chunks
      for (let i = 0; i < previousMeta.count; i += 1) {
        const chunkKey = `${key}${CHUNK_SUFFIX_PREFIX}${i}`;
        node?.setSharedPluginData(namespace, chunkKey, '');
      }
    }

    return;
  }

  if (!['values', 'themes'].includes(key)) {
    node?.setSharedPluginData(namespace, key, value);
    return;
  }

  const metaKey = `${key}${METADATA_SUFFIX}`;
  // Read existing metadata BEFORE overwriting it so stale chunks can be removed
  const previousMeta = parseChunkMetadata(node?.getSharedPluginData(namespace, metaKey));

  // Get the UTF-8 byte length (Figma enforces its 100 kB per-entry limit in UTF-8 bytes)
  const byteLength = getUTF8StringSize(value);
  // If the value is small enough, store it directly
  if (byteLength <= MAX_CHUNK_SIZE) {
    // Store the data before updating metadata so a failed write cannot leave
    // metadata pointing to stale or missing single-entry data
    node?.setSharedPluginData(namespace, key, value);

    // Set metadata to indicate single storage
    node?.setSharedPluginData(namespace, metaKey, JSON.stringify({ type: 'single' }));

    // Clean up any old chunks
    if (previousMeta?.type === 'chunked' && previousMeta.count) {
      for (let i = 0; i < previousMeta.count; i += 1) {
        const chunkKey = `${key}${CHUNK_SUFFIX_PREFIX}${i}`;
        node?.setSharedPluginData(namespace, chunkKey, '');
      }
    }
  } else {
    // Split the data into chunks that each fit within Figma's UTF-8 per-entry limit
    const chunks = splitIntoChunks(value, MAX_CHUNK_SIZE);
    const numChunks = chunks.length;

    // Store all chunks BEFORE updating metadata so a failed chunk write cannot
    // leave metadata pointing to missing chunks
    for (let i = 0; i < numChunks; i += 1) {
      const chunkKey = `${key}${CHUNK_SUFFIX_PREFIX}${i}`;
      node?.setSharedPluginData(namespace, chunkKey, chunks[i]);
    }

    // Set metadata to indicate chunked storage only after all chunks succeed
    node?.setSharedPluginData(
      namespace,
      metaKey,
      JSON.stringify({
        type: 'chunked',
        count: numChunks,
      }),
    );

    // Clear the main key to avoid confusion
    node?.setSharedPluginData(namespace, key, '');

    // Clean up any obsolete chunks
    if (previousMeta?.type === 'chunked' && previousMeta.count && previousMeta.count > numChunks) {
      for (let i = numChunks; i < previousMeta.count; i += 1) {
        const chunkKey = `${key}${CHUNK_SUFFIX_PREFIX}${i}`;
        node?.setSharedPluginData(namespace, chunkKey, '');
      }
    }
  }
}
