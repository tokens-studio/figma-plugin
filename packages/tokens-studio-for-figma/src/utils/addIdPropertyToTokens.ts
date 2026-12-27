import { v4 as uuidv4 } from 'uuid';
import { AnyTokenList } from '@/types/tokens';
import validateStudioTokensExtensions from './validateStudioTokensExtensions';

export default function addIdPropertyToTokens(tokens: Record<string, AnyTokenList>) {
  return Object.fromEntries(Object.entries(tokens).map(([key, rows]) => [key, rows.map((token) => {
    if (typeof token.$extensions?.['studio.tokens']?.id !== 'undefined') return token;
    return {
      ...token,
      $extensions: {
        ...token.$extensions,
        'studio.tokens': { ...validateStudioTokensExtensions(token), id: uuidv4() },
      },
    };
  })])) as Record<string, AnyTokenList>;
}
