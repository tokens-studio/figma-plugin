import type { RootState } from '@/app/store';
import { sanitizeNewTokensForStudio } from './sanitizeForStudio';

/**
 * The imported tokens that Tokens Studio gets as new: new tokens, and the changed tokens of a renamed collection,
 * whose set is new in Studio too. Sanitized at the Studio boundary: characters that would corrupt the ledger's
 * reference or token-set parsing are stripped.
 */
export function importedTokensToCreateInStudio(tokenState: RootState['tokenState']) {
  const { importedTokens, tokens: localTokens = {} } = tokenState;
  const updatedTokensInNewSets = (importedTokens?.updatedTokens || []).filter((token) => token.parent && !localTokens[token.parent]);
  return sanitizeNewTokensForStudio([...(importedTokens?.newTokens || []), ...updatedTokensInNewSets]);
}
