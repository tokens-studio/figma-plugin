import addIdPropertyToTokens from './addIdPropertyToTokens';

describe('addIdPropertyToTokens', () => {
  it('adds an id when studio.tokens is null and keeps other extensions', () => {
    const token = {
      name: 'a', value: '1', type: 'number', $extensions: { 'studio.tokens': null, 'com.example': { keep: true } },
    } as any;
    expect(addIdPropertyToTokens({ core: [token] })).toEqual({
      core: [{
        ...token,
        $extensions: { 'studio.tokens': { id: expect.any(String) }, 'com.example': { keep: true } },
      }],
    });
  });
});
