import set from 'set-value';
import type { DocumentGroups } from '@/core/formats/document';
import { expand } from '@/utils/expand';
import { AnyTokenList } from '@/types/tokens';
import { TokenTypes } from '@/constants/TokenTypes';
import removeTokenId from './removeTokenId';
import { convertTokenToFormat } from './convertTokenToFormat';
import { addGroupFields, groupTypePath } from '@/core/formats/write';
import { TokenFormat, TokenFormatOptions } from '@/plugin/TokenFormatStoreClass';

type Options = {
  format?: TokenFormatOptions;
  groups?: DocumentGroups;
  formats?: Record<string, TokenFormatOptions>;
  tokens: Record<string, AnyTokenList>;
  tokenSets: string[];
  resolvedTokens: AnyTokenList;
  includeAllTokens?: boolean;
  includeParent?: boolean;
  expandTypography?: boolean;
  expandShadow?: boolean;
  expandComposition?: boolean;
  expandBorder?: boolean;
  storeTokenIdInJsonEditor?: boolean
};

export default function formatTokens({
  tokens,
  tokenSets,
  resolvedTokens: _resolvedTokens,
  format: fallback = TokenFormat.format,
  formats,
  groups,
  includeAllTokens = false,
  includeParent = true,
  expandTypography = false,
  expandShadow = false,
  expandComposition = false,
  expandBorder = false,
  storeTokenIdInJsonEditor = false,
}: Options) {
  const nestUnderParent = includeAllTokens ? true : includeParent;

  const tokenObj = {};
  tokenSets.forEach((tokenSet) => {
    const format = formats?.[tokenSet] ?? fallback;
    tokens[tokenSet]?.forEach((token) => {
      const { name, ...tokenWithoutName } = removeTokenId(token, !storeTokenIdInJsonEditor);

      const convertedToFormat = convertTokenToFormat(tokenWithoutName, false, format);
      // set type of group level
      if (token.inheritTypeLevel) {
        const nameToSet = groupTypePath(token.name, token.inheritTypeLevel, format);
        set(tokenObj, nestUnderParent ? [tokenSet, nameToSet].join('.') : nameToSet, token.type, { merge: true });
      }
      const expandValue = (token.type === TokenTypes.TYPOGRAPHY && expandTypography)
        || (token.type === TokenTypes.BOX_SHADOW && expandShadow)
        || (token.type === TokenTypes.COMPOSITION && expandComposition)
        || (token.type === TokenTypes.BORDER && expandBorder);
      // A composite alias stays a string even when the export expands other values.
      const output = expandValue && typeof token.value === 'object' && token.value !== null
        ? expand(token.value, format) : convertedToFormat;
      set(tokenObj, nestUnderParent ? [tokenSet, name].join('.') : name, output);
    });
    addGroupFields(tokenObj, groups?.[tokenSet], format, nestUnderParent ? tokenSet : undefined);
  });

  return JSON.stringify(tokenObj, null, 2);
}
