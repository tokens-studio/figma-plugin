import parseTokenValues from '../parseTokenValues';
import input from '../test/github/input.json';
import output from '../test/github/output.json';

describe('parseTokenValues', () => {
  it('converts object-like tokens to an array but keeps order', () => {
    expect(parseTokenValues(input)).toEqual(output);
  });

  describe('generated token ids', () => {
    const $extensions = { id: 'studio-1', 'studio.tokens': { id: '458c251f-6fb5-4c96-9215-13db86f154e4' } };
    const token = { name: 'a', type: 'color', value: '#000' };
    const expected = { global: [{ ...token, $extensions: { id: 'studio-1' } }] };

    it.each([
      ['a list of tokens', [{ ...token, $extensions }]],
      ['token lists per set', { global: [{ ...token, $extensions }] }],
      ['nested JSON', { global: { a: { type: 'color', value: '#000', $extensions } } }],
    ])('are removed from %s', (_, tokens) => {
      expect(parseTokenValues(tokens as any)).toEqual(expected);
      expect(parseTokenValues(tokens as any, true)).toEqual(expected);
    });
  });
});
