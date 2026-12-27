import { compressToUTF16 } from 'lz-string';
import { decodeThemes, decodeValues, encodeDocumentPart } from '@/figmaStorage/documentCodec';

it('reads plain JSON and preserves compressed values, aliases and theme links', () => {
  const values = '{"base":[{"name":"link","type":"color","value":"{blue}","$extensions":{"vendor":{"alpha":0}}}]}';
  const themes = '[{"id":"a","name":"A","selectedTokenSets":{"base":"enabled"},"$figmaVariableReferences":{"link":"key"}}]';
  for (const [text, decode] of [[values, decodeValues], [themes, decodeThemes]] as const) {
    const original = JSON.parse(text);
    expect(decode(text, false)).toEqual(original);
    const stored = compressToUTF16(text);
    expect(encodeDocumentPart(original)).toBe(stored);
    expect(decode(stored, true)).toEqual(original);
  }
  expect(decodeThemes('{}', false)).toEqual([]);
  expect(() => decodeValues('{"partial":', false)).toThrow();
});
