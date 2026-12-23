import { AVATAR_RAMPS, AVATAR_SHAPES, generateAvatar } from './generatedAvatar';

describe('generateAvatar', () => {
  // Studio pins these seeds in frontends/nuxt-vue/app/utils/__tests__/generatedAvatar.spec.ts.
  // Matching them means an org or project shows the same avatar here as in Studio.
  it('draws the same avatar as Studio for a seed', () => {
    expect(generateAvatar('Acme Corporation')).toMatchObject({
      hue: 'orange',
      background: '#ff764c',
      shape: { name: 'shimmer', fill: '#6c2b17', transform: 'translate(38.15 61.51) rotate(202) scale(0.827) translate(-80 -80)' },
    });
    expect(generateAvatar('f27d2c8d-6f4c-4055-aad0-aa0215733e9a')).toMatchObject({
      hue: 'yellow',
      background: '#332603',
      shape: { name: 'shimmer', fill: '#dcab15', transform: 'translate(77.42 27.4) rotate(168) scale(1.025) translate(-80 -80)' },
    });
    expect(generateAvatar('a1b2c3d4e5f6')).toMatchObject({
      hue: 'pink',
      background: '#f4dbe0',
      shape: { name: 'flower-14', fill: '#ff709c', transform: 'translate(65.25 60.66) rotate(341) scale(0.54) translate(-100 -100)' },
    });
  });

  it('is deterministic and draws the silhouette from the brand set', () => {
    const avatar = generateAvatar('seed-one');
    expect(generateAvatar('seed-one')).toEqual(avatar);
    expect(avatar.shape.d).toBe(AVATAR_SHAPES[avatar.shape.name].d);
    expect(AVATAR_RAMPS[avatar.hue]).toContain(avatar.background);
    expect(AVATAR_RAMPS[avatar.hue]).toContain(avatar.shape.fill);
  });

  it('gives different seeds different avatars', () => {
    expect(generateAvatar('seed-one')).not.toEqual(generateAvatar('seed-two'));
  });
});
