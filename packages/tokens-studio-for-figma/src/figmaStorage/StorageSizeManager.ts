import { getUTF16StringSize } from '@/utils/getUTF16StringSize';

export const SAFE_STORAGE_LIMIT = 4 * 1024 * 1024; // 4MB in bytes

export async function getStorageSize(): Promise<number> {
  const keys = await figma.clientStorage.keysAsync();
  // Get all keys that contain either tokens or themes
  const storageKeys = keys.filter((key) => key.includes('/tokens/'));
  const values = await Promise.all(storageKeys.map((key) => figma.clientStorage.getAsync(key)));
  return values.reduce((totalSize, value) => {
    if (typeof value === 'string' && value.length > 0) {
      return totalSize + getUTF16StringSize(value);
    }
    return totalSize;
  }, 0);
}
