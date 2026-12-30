import Color from 'colorjs.io';
import { ColorModifier } from '@/types/Modifier';
import { modifyColorToColor } from './modifyColor';

// Match colorjs.io's internal toPrecision(n, 3) rounding used by toString({ inGamut: true, precision: 3 })
// so hex output stays byte-for-byte identical without serializing and re-parsing a CSS color string.
function roundToPrecision3(n: number): number {
  const integerLength = String(Math.floor(n)).length;
  if (integerLength < 3) {
    return +n.toFixed(3 - integerLength);
  }
  const p10 = 10 ** (integerLength - 3);
  return Math.round(n / p10) * p10;
}

function normalizeColorPrecision3(color: Color): Color {
  const target = color.inGamut() ? color : color.toGamut();
  const isSrgb = target.spaceId === 'srgb';
  target.coords = target.coords.map((c) => {
    const clean = c || 0;
    return isSrgb ? roundToPrecision3(clean * 100) / 100 : roundToPrecision3(clean);
  }) as [number, number, number];
  if (target.alpha < 1) {
    target.alpha = roundToPrecision3(target.alpha);
  }
  return target;
}

export function convertModifiedColorToHex(baseColor: string, modifier: ColorModifier) {
  try {
    const modifiedColor = normalizeColorPrecision3(modifyColorToColor(baseColor, modifier));
    return modifiedColor.to('srgb').toString({ format: 'hex' });
  } catch (e) {
    try {
      return new Color(baseColor).to('srgb').toString({ format: 'hex' });
    } catch {
      return baseColor;
    }
  }
}
