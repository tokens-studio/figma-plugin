import { exportCheckpoint } from './CanceledError';
import { SingleBoxShadowToken } from '@/types/tokens';
import setEffectValuesOnTarget from './setEffectValuesOnTarget';
import { reconcileStyles } from '@/figma/stylePlan';

export default async function updateEffectStyles({
  effectTokens,
  baseFontSize,
  shouldCreate = false,
  shouldRename = false,
  onProgress,
}: {
  effectTokens: SingleBoxShadowToken<true, { path: string; styleId: string }>[];
  baseFontSize: string;
  shouldCreate?: boolean;
  shouldRename?: boolean;
  onProgress?: (completed: number) => void;
}) {
  return reconcileStyles(effectTokens, figma.getLocalEffectStyles(), {
    shouldCreate,
    shouldRename,
    onProgress,
    checkActive: exportCheckpoint(),
    create: () => figma.createEffectStyle(),
    write: (target, token) => setEffectValuesOnTarget(target, token, baseFontSize),
  });
}
