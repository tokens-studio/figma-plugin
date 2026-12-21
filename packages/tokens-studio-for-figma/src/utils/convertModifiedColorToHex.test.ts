import { ColorModifierTypes } from '@/constants/ColorModifierTypes';
import { ColorSpaceTypes } from '@/constants/ColorSpaceTypes';
import { convertModifiedColorToHex } from './convertModifiedColorToHex';
import { ColorModifier } from '@/types/Modifier';

describe('convertModifiedColorToHex', () => {
  it('should be able to lighten the color', () => {
    const baseColor = '#ff0033';
    const lightenModifier = {
      type: ColorModifierTypes.LIGHTEN,
      space: ColorSpaceTypes.LCH,
      value: '0.3',
    } as ColorModifier;
    expect(convertModifiedColorToHex(baseColor, lightenModifier)).toEqual('#ff756b');
  });

  it('should be able to darken the color', () => {
    const baseColor = '#ff0033';
    const darkenModifier = {
      type: ColorModifierTypes.DARKEN,
      space: ColorSpaceTypes.LCH,
      value: '0.3',
    } as ColorModifier;
    expect(convertModifiedColorToHex(baseColor, darkenModifier)).toEqual('#ad1b26');
  });

  it('should be able to add alpha to the color', () => {
    const baseColor = '#ff0033';
    const alphaModifier = {
      type: ColorModifierTypes.ALPHA,
      space: ColorSpaceTypes.LCH,
      value: '0.3',
    } as ColorModifier;
    expect(convertModifiedColorToHex(baseColor, alphaModifier)).toEqual('#ff00334d');
  });

  it('should be able to mix the color', () => {
    const baseColor = '#ff0033';
    const lightenModifier = {
      type: ColorModifierTypes.MIX,
      space: ColorSpaceTypes.SRGB,
      value: '0.3',
      color: '#334455',
    } as ColorModifier;
    expect(convertModifiedColorToHex(baseColor, lightenModifier)).toEqual('#c2143d');
  });

  it('preserves exact precision: 3 hex parity on sRGB mix, out-of-gamut colors, and invalid input fallback', () => {
    expect(
      convertModifiedColorToHex('#ff2277', {
        type: ColorModifierTypes.MIX,
        space: ColorSpaceTypes.SRGB,
        value: '0.5',
        color: '#ff0000',
      } as ColorModifier),
    ).toEqual('#ff113b');

    // Out-of-gamut P3 color triggers toGamut() clamping before rounding
    expect(
      convertModifiedColorToHex('color(display-p3 1.2 -0.1 0.5)', {
        type: ColorModifierTypes.LIGHTEN,
        space: ColorSpaceTypes.P3,
        value: '0',
      } as ColorModifier),
    ).toMatch(/^#[0-9a-f]{6}$/);

    // Exact LCH mix parity with main (preserves intermediate mix string rounding on hue boundary)
    expect(
      convertModifiedColorToHex('#2a1de9', {
        type: ColorModifierTypes.MIX,
        space: ColorSpaceTypes.LCH,
        value: '0',
        color: '#d513e1',
      } as ColorModifier),
    ).toEqual('#301be8');

    // Invalid mix color on a valid non-hex base color still converts baseColor to hex
    expect(
      convertModifiedColorToHex('hsl(200, 50%, 50%)', {
        type: ColorModifierTypes.MIX,
        space: ColorSpaceTypes.SRGB,
        value: '0.5',
        color: '{x}',
      } as ColorModifier),
    ).toEqual('#4095bf');

    // Invalid base color falls back to returning baseColor unchanged
    expect(
      convertModifiedColorToHex('not-a-color', {
        type: ColorModifierTypes.LIGHTEN,
        space: ColorSpaceTypes.SRGB,
        value: '0.2',
      } as ColorModifier),
    ).toEqual('not-a-color');
  });
});
