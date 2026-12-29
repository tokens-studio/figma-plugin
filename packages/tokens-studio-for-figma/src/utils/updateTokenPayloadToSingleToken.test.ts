import { TokenTypes } from '@/constants/TokenTypes';
import type { UpdateTokenPayload } from '@/types/payloads';
import { updateTokenPayloadToSingleToken } from './updateTokenPayloadToSingleToken';

describe('updateTokenPayloadToSingleToken', () => {
  const payload = {
    parent: 'global', name: 'a', type: TokenTypes.COLOR, value: '#000',
  } as UpdateTokenPayload;

  it('adds nothing to a plain token', () => {
    expect(updateTokenPayloadToSingleToken(payload)).toStrictEqual({ name: 'a', type: TokenTypes.COLOR, value: '#000' });
  });

  it('keeps the description, the deprecation and all extensions', () => {
    const metadata = {
      description: 'text',
      $deprecated: 'use b',
      $extensions: { id: 'studio-1', 'com.figma.scopes': ['GAP'], 'studio.tokens': { urn: 'urn:a' } },
    };
    expect(updateTokenPayloadToSingleToken({ ...payload, ...metadata } as UpdateTokenPayload)).toStrictEqual({
      name: 'a', type: TokenTypes.COLOR, value: '#000', ...metadata,
    });
  });
});
