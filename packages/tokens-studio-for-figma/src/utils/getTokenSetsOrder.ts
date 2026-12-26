import { TokenSetStatus } from '@/constants/TokenSetStatus';
import { UsedTokenSetsMap } from '@/types';
import { SingleToken } from '@/types/tokens';
import { sortSets } from './sortSets';

export function getTokenSetsOrder(
  tokens: Record<string, SingleToken[]>,
  usedSets: UsedTokenSetsMap,
  overallConfig: UsedTokenSetsMap,
  activeTokenSet?: string,
): { tokenSetsOrder: string[]; usedSetsList: string[]; overallSets: string[]; } {
  const originalTokenSetOrder = Object.keys(tokens);
  const usedSetsList = originalTokenSetOrder.filter((key) => key !== activeTokenSet
    && (usedSets[key] === TokenSetStatus.ENABLED || usedSets[key] === TokenSetStatus.SOURCE));
  if (activeTokenSet && originalTokenSetOrder.includes(activeTokenSet)) usedSetsList.push(activeTokenSet);
  const used = new Set(usedSetsList);
  const overallSets = originalTokenSetOrder
    .filter((set) => !used.has(set))
    .sort((a, b) => sortSets(a, b, overallConfig));

  const tokenSetsOrder = [...overallSets, ...usedSetsList];

  return { tokenSetsOrder, usedSetsList, overallSets };
}
