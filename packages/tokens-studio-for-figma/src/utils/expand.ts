import { SingleToken } from '@/types/tokens';
import { keysFor } from '@/core/formats/keys';
import { convertToDefaultProperty } from './convertToDefaultProperty';
import { TokenFormat } from '@/plugin/TokenFormatStoreClass';

type Result = { [key: string]: Result | string | number };

export function expand(token: SingleToken['value'], format = TokenFormat.format): Result {
  const { tokenValueKey, tokenTypeKey } = keysFor(format);
  return Object.fromEntries(Object.entries(token).map(([key, value]) => [
    key,
    typeof value === 'string' || typeof value === 'number'
      ? { [tokenValueKey]: value, [tokenTypeKey]: convertToDefaultProperty(key) }
      : expand(value, format),
  ]));
}
