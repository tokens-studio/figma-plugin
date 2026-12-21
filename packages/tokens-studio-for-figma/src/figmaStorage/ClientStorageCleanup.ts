function getTokenPrefix(key: string): string {
  return key.slice(0, key.indexOf('/tokens/'));
}

export async function cleanupOldTokenPrefixes(currentPrefix: string) {
  const keys = await figma.clientStorage.keysAsync();
  // Get all keys that contain either tokens or themes
  const storageKeys = keys.filter((key) => key.includes('/tokens/'));
  // Filter keys that don't belong to the current prefix (fileKey)
  const otherPrefixKeys = storageKeys.filter((key) => getTokenPrefix(key) !== currentPrefix);

  // Preserve other files that have unsaved changes (checkForChanges === true / 'true')
  const checkForChangesKeys = otherPrefixKeys.filter((key) => key.endsWith('/tokens/checkForChanges'));
  const protectedPrefixes = new Set<string>();

  if (checkForChangesKeys.length > 0) {
    const checkValues = await Promise.all(
      checkForChangesKeys.map((key) => figma.clientStorage.getAsync(key)),
    );
    checkForChangesKeys.forEach((key, index) => {
      const value = checkValues[index];
      if (value === true || value === 'true') {
        protectedPrefixes.add(getTokenPrefix(key));
      }
    });
  }

  const keysToDelete = otherPrefixKeys.filter((key) => !protectedPrefixes.has(getTokenPrefix(key)));
  await Promise.all(keysToDelete.map((key) => figma.clientStorage.deleteAsync(key)));
}
