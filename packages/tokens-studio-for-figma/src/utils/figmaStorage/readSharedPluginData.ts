import { CHUNKED_KEYS } from './chunkedKeys';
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

/**
 * Reads every chunk that is stored, whatever the metadata says
 */
function readChunks(namespace: string, key: string, node: BaseNode): string[] {
  const chunks: string[] = [];
  let chunk = node?.getSharedPluginData(namespace, `${key}${CHUNK_SUFFIX_PREFIX}0`);
  while (chunk) {
    chunks.push(chunk);
    chunk = node?.getSharedPluginData(namespace, `${key}${CHUNK_SUFFIX_PREFIX}${chunks.length}`);
  }
  return chunks;
}

/**
 * Reads data from Figma's shared plugin data, automatically handling chunked data if present
 * @param namespace The namespace to read from
 * @param key The key to read from
 * @param node The node to read from (defaults to figma.root)
 * @param parse Turns the stored string into the result. It throws if the string is damaged, so that other chunks can be tried
 * @returns The parsed data or null if no readable data is found
 */
export async function readSharedPluginData<V = string>(
  namespace: string,
  key: string,
  node: BaseNode = figma.root,
  parse: (value: string) => V | null = (value) => value as unknown as V,
): Promise<V | null> {
  // For any properties other than values and themes, use regular read, no chunking
  if (!CHUNKED_KEYS.includes(key)) {
    const value = node?.getSharedPluginData(namespace, key);
    return value ? parse(value) : null;
  }

  const tryParse = (value: string): V | null => {
    try {
      return parse(value);
    } catch (err) {
      return null;
    }
  };

  // First, check if there's metadata for chunked data
  const metaKey = `${key}${METADATA_SUFFIX}`;
  const metaValue = node?.getSharedPluginData(namespace, metaKey);
  let metadata: ChunkedDataMetadata | null = null;

  if (metaValue) {
    try {
      metadata = JSON.parse(metaValue) as ChunkedDataMetadata;
    } catch (err) {
      console.error('Error parsing metadata:', err);
      return null;
    }
    if (metadata?.type !== 'single' && !(metadata?.type === 'chunked' && metadata.count)) {
      console.error('Unknown metadata type or missing count:', metadata);
      return null;
    }
  }

  // Up to 2.13.5 the metadata was written before the data, and old chunks were never cleared. If Figma rejected the
  // data, the metadata does not describe what is stored, but the last save is often still there.
  let chunks = metadata?.type === 'chunked' ? readChunks(namespace, key, node) : [];

  // A complete chunked save always clears the main key. If it still has a value, that is the last save.
  const value = node?.getSharedPluginData(namespace, key);
  if (value) {
    const parsedValue = tryParse(value);
    if (parsedValue !== null) {
      return parsedValue;
    }
    if (metadata?.type !== 'chunked') {
      console.error(`Could not read the stored ${key}`);
      return null;
    }
  }

  // A single save never stores an empty value, so Figma rejected this one. The save before it may have used chunks.
  if (metadata?.type === 'single') {
    chunks = readChunks(namespace, key, node);
  }

  const recordedCount = metadata?.count ?? 0;
  if (!chunks.length && !recordedCount) {
    return null;
  }

  // The recorded count is right after every complete save. Otherwise all chunks belong to the last save, or the last
  // ones are left from an older, larger save.
  const counts = new Set([recordedCount, ...chunks.map((_, i) => chunks.length - i)]);
  for (const count of counts) {
    const parsedValue = count > 0 && count <= chunks.length ? tryParse(chunks.slice(0, count).join('')) : null;
    if (parsedValue !== null) {
      return parsedValue;
    }
  }

  console.error(chunks.length < recordedCount ? 'One or more chunks are missing' : 'Could not read the stored chunks');
  return null;
}
