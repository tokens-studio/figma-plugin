import { keysFor, TokenFormatOptions } from '@/core/formats/keys';

export { TokenFormatOptions };
export const TOKEN_FORMAT_OPTIONS = {
  [TokenFormatOptions.DTCG]: { label: 'DTCG', value: TokenFormatOptions.DTCG },
  [TokenFormatOptions.Legacy]: { label: 'Legacy', value: TokenFormatOptions.Legacy },
};

// Compatibility for callers that still select the UI's current export format.
export class TokenFormatStoreClass {
  public format = TokenFormatOptions.DTCG;

  public tokenValueKey = keysFor(this.format).tokenValueKey;

  public tokenTypeKey = keysFor(this.format).tokenTypeKey;

  public tokenDescriptionKey = keysFor(this.format).tokenDescriptionKey;

  public setFormat = (format: TokenFormatOptions) => {
    this.format = format;
    Object.assign(this, keysFor(format));
  };

  public getFormat = () => this.format;
}

export const TokenFormat = new TokenFormatStoreClass();
export const { setFormat, getFormat } = TokenFormat;
