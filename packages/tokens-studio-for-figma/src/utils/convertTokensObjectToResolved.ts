import { TokenEngine, readDocument } from '@/core';
import { TransformerOptions } from './types';
import convertTokensToGroupedObject from './convertTokensToGroupedObject';
import { SetTokenDataPayload } from '@/types/payloads';
import { TokenSetStatus } from '@/constants/TokenSetStatus';

// Takes Figma Tokens input, resolves all aliases while respecting user's theme choice and outputs an object with resolved tokens, ready to be consumed by style dictionary.
export default function convertTokensObjectToResolved(
  tokens: SetTokenDataPayload['values'],
  usedSets: string[] = [],
  excludedSets: string[] = [],
  options: TransformerOptions = {
    expandTypography: false,
    expandShadow: false,
    expandComposition: false,
    expandBorder: false,
    preserveRawValue: false,
    resolveReferences: true,
  },
) {
  const { sets, formats } = readDocument(tokens);
  const resolved = new TokenEngine().resolve(sets, {
    usedSets: Object.fromEntries(usedSets.map((name) => [name, TokenSetStatus.ENABLED])),
  });
  return convertTokensToGroupedObject(resolved, excludedSets, options, formats);
}
