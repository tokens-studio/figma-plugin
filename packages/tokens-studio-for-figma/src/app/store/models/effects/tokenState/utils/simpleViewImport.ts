import { studioText } from '@/utils/tokensStudio/studioText';

// The message for tokens an import couldn't send to a Tokens Studio project in Simple view, because their set
// isn't one of its modes' sets. Studio makes sets only with a collection or a mode.
export function refusedSetsMessage(setNames: string[]): string {
  const unique = Array.from(new Set(setNames));
  const list = unique.slice(0, 3).map((name) => `"${name}"`).join(', ');
  const sets = unique.length > 3 ? studioText('simpleView.import.andMore', { list, count: unique.length - 3 }) : list;
  return studioText('simpleView.import.refusedSets', { sets });
}

export type MissingDefaultMode = { collection: string; mode: string };

// The message for a collection an import sent nothing to: its other modes have tokens its default mode lacks,
// and Studio keeps every token in its collection's default mode.
export function missingDefaultModeMessage(missing: MissingDefaultMode[]): string {
  const collections = missing.map((item) => studioText('simpleView.import.collectionWithDefault', item)).join(', ');
  return studioText('simpleView.import.missingDefaultMode', { collections });
}
