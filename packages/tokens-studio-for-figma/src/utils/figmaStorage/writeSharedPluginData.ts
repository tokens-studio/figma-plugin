import { getUTF16StringSize } from '@/utils/getUTF16StringSize';
import { splitIntoChunks } from '@/utils/splitIntoChunks';

// Maximum size for a single chunk in bytes (95KB to stay safely under Figma's 100KB limit)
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

  // Get the byte length
  const byteLength = getUTF16StringSize(value);
  // If the value is small enough, store it directly
  if (byteLength <= MAX_CHUNK_SIZE) {
    // Set metadata to indicate single storage
    node?.setSharedPluginData(namespace, metaKey, JSON.stringify({ type: 'single' }));

    // Store the data
    node?.setSharedPluginData(namespace, key, value);

    // Clean up any old chunks
    if (previousMeta?.type === 'chunked' && previousMeta.count) {
      for (let i = 0; i < previousMeta.count; i += 1) {
        const chunkKey = `${key}${CHUNK_SUFFIX_PREFIX}${i}`;
        node?.setSharedPluginData(namespace, chunkKey, '');
      }
    }
  } else {
    // Split the data into chunks
    const chunks = splitIntoChunks(value, MAX_CHUNK_SIZE);
    const numChunks = chunks.length;

    // Set metadata to indicate chunked storage
    node?.setSharedPluginData(
      namespace,
      metaKey,
      JSON.stringify({
        type: 'chunked',
        count: numChunks,
      }),
    );

    // Store each chunk
    for (let i = 0; i < numChunks; i += 1) {
      const chunkKey = `${key}${CHUNK_SUFFIX_PREFIX}${i}`;
      node?.setSharedPluginData(namespace, chunkKey, chunks[i]);
    }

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
