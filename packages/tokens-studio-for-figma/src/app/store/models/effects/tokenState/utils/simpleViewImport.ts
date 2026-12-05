// The message for tokens an import couldn't send to a Tokens Studio project in Simple view, because their set
// isn't one of its modes' sets. Studio makes sets only with a collection or a mode.
export function refusedSetsMessage(setNames: string[]): string {
  const unique = Array.from(new Set(setNames));
  const listed = unique.slice(0, 3).map((name) => `"${name}"`).join(', ');
  const more = unique.length > 3 ? ` and ${unique.length - 3} more` : '';
  return 'This project uses Simple view in Tokens Studio, where sets follow collections and modes. '
    + `Nothing was imported into ${listed}${more}: add the collection and its modes in Manage themes first, then import again.`;
}

export type MissingDefaultMode = { collection: string; mode: string };

// The message for a collection an import sent nothing to: its other modes have tokens its default mode lacks,
// and Studio keeps every token in its collection's default mode.
export function missingDefaultModeMessage(missing: MissingDefaultMode[]): string {
  const listed = missing.map(({ collection, mode }) => `"${collection}" (default mode "${mode}")`).join(', ');
  return 'This project uses Simple view in Tokens Studio, where every token exists in its collection\'s default mode. '
    + `Nothing was imported into ${listed}: import the default mode too, or add the tokens there first, then import again.`;
}
