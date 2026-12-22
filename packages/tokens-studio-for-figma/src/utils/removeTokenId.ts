import omit from 'just-omit';
import type { SingleToken } from '@/types/tokens';

type Extensions = NonNullable<SingleToken['$extensions']>;

function withExtensions<T extends SingleToken>(token: T, $extensions: Extensions): T {
  return (Object.keys($extensions).length > 0 ? { ...token, $extensions } : omit(token, '$extensions')) as T;
}

/**
 * Removes the random id that older plugin versions added to every token. Nothing reads it.
 * Keeps `$extensions.id`, which the Tokens Studio sync needs, and returns the same token when there is no such id.
 */
export function removeGeneratedTokenId<T extends SingleToken>(token: T): T {
  const studioTokens = token?.$extensions?.['studio.tokens'];
  if (!studioTokens || typeof studioTokens !== 'object' || !('id' in studioTokens)) return token;

  const rest = omit(studioTokens, 'id');
  return withExtensions(token, (Object.keys(rest).length > 0
    ? { ...token.$extensions, 'studio.tokens': rest }
    : omit(token.$extensions!, 'studio.tokens')) as Extensions);
}

/**
 * Removes the generated id and the Tokens Studio id, for tokens that leave the Tokens Studio sync:
 * exported or pushed JSON, and tokens saved in the Figma document.
 */
export default function removeTokenId<T extends SingleToken>(token: T): T {
  if (!token?.$extensions) return token;

  const $extensions = { ...removeGeneratedTokenId(token).$extensions } as Extensions;
  delete $extensions.id;
  if ($extensions['studio.tokens'] && Object.keys($extensions['studio.tokens']).length === 0) {
    delete $extensions['studio.tokens'];
  }
  return withExtensions(token, $extensions);
}
