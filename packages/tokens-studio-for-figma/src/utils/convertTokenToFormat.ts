import { keysFor } from '@/core/formats/keys';
import { TokenFormat } from '@/plugin/TokenFormatStoreClass';

export function convertTokenToFormat(token, isExpanded = false, format = TokenFormat.format) {
  const keys = keysFor(format);
  const {
    type, value, description, ...remainingTokenValues
  } = token;
  if (isExpanded) {
    const returnedToken = {};
    Object.entries(token).forEach(([key, val]) => {
      returnedToken[key] = convertTokenToFormat(val, false, format);
    });
    return returnedToken;
  }
  if ((typeof value === 'undefined')) return token;
  const returnValue = {
    ...remainingTokenValues,
    // Use explicit undefined check instead of truthy check to include falsy values like 0
    ...(value !== undefined ? { [keys.tokenValueKey]: value } : {}),
    ...(type && !token.inheritTypeLevel ? { [keys.tokenTypeKey]: type } : {}),
    ...(description !== undefined ? { [keys.tokenDescriptionKey]: description } : {}),
  };
  delete returnValue.inheritTypeLevel;
  return returnValue;
}
