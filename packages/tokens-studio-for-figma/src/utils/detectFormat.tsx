import { TokenFormat } from '@/plugin/TokenFormatStoreClass';
import { detectTokenFormat } from '@/core/formats/keys';
import type { Tokens } from './convertTokens';

export function detectFormat(tokens: Tokens, shouldSet: boolean) {
  const format = detectTokenFormat(tokens);
  if (shouldSet) TokenFormat.setFormat(format);
  return format;
}
