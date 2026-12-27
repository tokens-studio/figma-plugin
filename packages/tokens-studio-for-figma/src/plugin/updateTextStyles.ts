import { exportCheckpoint } from './CanceledError';
import { SingleTypographyToken } from '@/types/tokens';
import { setTextValuesOnTarget } from './setTextValuesOnTarget';
import { reconcileStyles } from '@/figma/stylePlan';

export default async function updateTextStyles(textTokens: SingleTypographyToken<true, { path: string, styleId: string }>[], baseFontSize: string, shouldCreate = false, shouldRename = false, onProgress?: (completed: number) => void) {
  return reconcileStyles(textTokens, figma.getLocalTextStyles(), {
    shouldCreate,
    shouldRename,
    onProgress,
    checkActive: exportCheckpoint(),
    create: () => figma.createTextStyle(),
    write: (target, token) => setTextValuesOnTarget(target, token, baseFontSize),
  });
}
