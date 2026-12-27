import { planStyleRemovals } from '@/figma/stylePlan';
import { AsyncMessageChannelHandlers } from '@/AsyncMessageChannel';
import { AsyncMessageTypes } from '@/types/AsyncMessages';

export const removeStylesWithoutConnection: AsyncMessageChannelHandlers[AsyncMessageTypes.REMOVE_STYLES_WITHOUT_CONNECTION] = async (msg) => {
  let count = 0;
  try {
    const localStyles = await Promise.all([
      figma.getLocalPaintStylesAsync(),
      figma.getLocalTextStylesAsync(),
      figma.getLocalEffectStylesAsync(),
    ]).then((results) => results.flat());
    for (const style of planStyleRemovals(localStyles, msg.usedStyleIds)) {
      style.remove();
      count += 1;
    }
  } catch (error) {
    console.error('Style cleanup stopped', error);
  }
  return { countOfRemovedStyles: count };
};
