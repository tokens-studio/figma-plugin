import { isLeaf } from '@/core/formats/read';
import { TokenFormat } from '@/plugin/TokenFormatStoreClass';
import { SingleToken } from '@/types/tokens';

export type SingleTokenValueObject = Pick<SingleToken, 'value'>;

export function isSingleTokenValueObject(token: SingleTokenValueObject | any): token is SingleTokenValueObject {
  return isLeaf(token, TokenFormat.tokenValueKey);
}
