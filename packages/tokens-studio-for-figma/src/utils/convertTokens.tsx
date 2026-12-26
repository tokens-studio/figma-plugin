import { TokenTypes } from '@/constants/TokenTypes';
import type { TokenGroupInJSON } from './is/isTokenGroupWithType';
import { TokenFormat } from '@/plugin/TokenFormatStoreClass';
import { readTokenSet } from '@/core/formats/read';

// This is a token as it is incoming, so we can't be sure of the values or types
export type TokenInJSON<T extends TokenTypes = any, V = any> = {
  $extensions?: {
    [key: string]: any;
    'studio.tokens'?: {
      [key: string]: any;
      id?: string;
      modify?: any;
    };
    id?: string;
  };
} & (
  | {
    type: T;
    value: V;
    description?: string;
  }
  | {
    $type: T;
    $value: V;
    $description?: string;
  }
);

export type Tokens =
  | Partial<Record<string, Partial<Record<TokenTypes, Record<string, TokenInJSON>>>>>
  | TokenGroupInJSON;

export default function convertToTokenArray({ tokens, shouldNormalize = false }: { tokens: Tokens, shouldNormalize?: boolean }) {
  return readTokenSet(tokens, TokenFormat.format, shouldNormalize);
}
