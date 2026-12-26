export enum TokenFormatOptions {
  DTCG = 'dtcg',
  Legacy = 'legacy',
}

const legacy = { tokenValueKey: 'value', tokenTypeKey: 'type', tokenDescriptionKey: 'description' } as const;
const dtcg = { tokenValueKey: '$value', tokenTypeKey: '$type', tokenDescriptionKey: '$description' } as const;

export function keysFor(format: TokenFormatOptions) {
  return format === TokenFormatOptions.DTCG ? dtcg : legacy;
}

export function detectTokenFormat(input: unknown): TokenFormatOptions {
  function hasDtcgValue(value: unknown): boolean {
    if (!value || typeof value !== 'object') return false;
    return '$value' in value || '$type' in value || Object.entries(value).some(([key, child]) => key !== '$extensions' && hasDtcgValue(child));
  }
  return hasDtcgValue(input) ? TokenFormatOptions.DTCG : TokenFormatOptions.Legacy;
}
