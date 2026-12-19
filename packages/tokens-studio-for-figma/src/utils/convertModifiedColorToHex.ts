import { ColorModifier } from '@/types/Modifier';
import { modifyColorToColor } from './modifyColor';

export function convertModifiedColorToHex(baseColor: string, modifier: ColorModifier) {
  try {
    const modifiedColor = modifyColorToColor(baseColor, modifier);
    return modifiedColor.to('srgb').toString({ format: 'hex' });
  } catch (e) {
    return baseColor;
  }
}
