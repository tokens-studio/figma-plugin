/** Placeholder for a token created in the plugin, until Studio has assigned its id. */
export const tokenPlaceholder = (set: string, name: string) => JSON.stringify(['token', set, name]);

/** Placeholder for a token set created in the plugin, until Studio has assigned its id. */
export const setPlaceholder = (set: string) => JSON.stringify(['set', set]);
