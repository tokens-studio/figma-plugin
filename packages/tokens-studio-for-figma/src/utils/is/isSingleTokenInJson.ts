import { isLeaf } from '@/core/formats/read';
import { TokenFormat } from '@/plugin/TokenFormatStoreClass';
import { TokenInJSON, Tokens } from '../convertTokens';

export function isSingleTokenInJSON(token: TokenInJSON | Tokens): token is TokenInJSON {
  return isLeaf(token, TokenFormat.tokenValueKey);
}
