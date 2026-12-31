// Imported or synced data can contain tokens without a name. They can't be listed or referenced,
// so UI code that reads `token.name` should skip them.
export function isNamedToken<T extends { name?: unknown }>(token: T): token is T & { name: string } {
  return typeof token?.name === 'string';
}
