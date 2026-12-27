import { useMemo } from 'react';
import { TokenTypes } from '@/constants/TokenTypes';
import { propertiesForTokenType } from '@/core/properties/menu';
import { SingleToken } from '@/types/tokens';

export function usePropertiesForTokenType(type: TokenTypes, value?: SingleToken['value']) {
  const multi = typeof value === 'string' && value.includes(' ');
  return useMemo(() => propertiesForTokenType(type, multi), [multi, type]);
}
