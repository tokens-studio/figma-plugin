import { compressToUTF16 } from 'lz-string';
import { getUTF8StringSize } from './getUTF8StringSize';

export function checkStorageSize(tokens: any): number {
  try {
    const stringifiedData = JSON.stringify(tokens);
    const compressedData = compressToUTF16(stringifiedData);

    // Figma counts the stored string in UTF-8
    const sizeInBytes = getUTF8StringSize(compressedData);
    const sizeInKB = sizeInBytes / 1024;

    return Number(sizeInKB.toFixed(1));
  } catch (e) {
    console.warn('Failed to check storage size:', e);
    return 0;
  }
}
