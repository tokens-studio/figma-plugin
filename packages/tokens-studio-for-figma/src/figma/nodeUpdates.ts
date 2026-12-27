import type { NodeTokenRefMap } from '@/types/NodeTokenRefMap';
import { isEqual } from '@/utils/isEqual';

type Binding = { id: string; tokens: NodeTokenRefMap };

// Newly selected or rebound nodes need a full application even for a partial
// update. Only reuse bindings from the immediately preceding successful pass.
export function nodeUpdates() {
  let previous = new Map<string, NodeTokenRefMap>();
  return async <T extends Binding>(nodes: T[], changed: ReadonlySet<string> | undefined, apply: (batch: T[]) => Promise<void>) => {
    const targets = changed ? nodes.filter(({ id, tokens }) => !isEqual(previous.get(id), tokens)
      || Object.values(tokens).some((name) => changed.has(name))) : nodes;
    previous.clear();
    await apply(targets);
    previous = new Map(nodes.map(({ id, tokens }) => [id, { ...tokens }]));
    return targets.length;
  };
}
