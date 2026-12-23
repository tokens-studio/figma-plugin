export async function cleanupOldTokenPrefixes(currentPrefix: string) {
  const keys = await figma.clientStorage.keysAsync();
  // Get all keys that contain either tokens or themes
  const storageKeys = keys.filter((key) => key.includes('/tokens/'));
  // Filter keys that don't start with the current prefix base (fileKey)
  const otherPrefixKeys = storageKeys.filter((key) => !key.startsWith(currentPrefix));

  for (const key of otherPrefixKeys) {
    await figma.clientStorage.deleteAsync(key);
  }
}

// Left on the device by the retired Second Screen feature: its sign-in session and the email used for it
const RETIRED_SECOND_SCREEN_KEYS = ['auth', 'usedEmail'];

export async function removeSecondScreenData() {
  try {
    await Promise.all(RETIRED_SECOND_SCREEN_KEYS.map((key) => figma.clientStorage.deleteAsync(key)));
  } catch (err) {
    console.error('Could not remove Second Screen data', err);
  }
}
