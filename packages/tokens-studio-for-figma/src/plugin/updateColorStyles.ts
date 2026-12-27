import { exportCheckpoint } from './CanceledError';
import type { PaintTarget } from '@/figma/styleTargets';
import setColorValuesOnTarget from './setColorValuesOnTarget';
import { reconcileStyles } from '@/figma/stylePlan';

export default async function updateColorStyles(colorTokens: PaintTarget[], shouldCreate = false, shouldRename = false, onProgress?: (completed: number) => void) {
  return reconcileStyles(colorTokens, figma.getLocalPaintStyles(), {
    shouldCreate,
    shouldRename,
    onProgress,
    checkActive: exportCheckpoint(),
    create: () => figma.createPaintStyle(),
    write: (target, token) => setColorValuesOnTarget({ target, token, key: 'paints' }),
  });
}
