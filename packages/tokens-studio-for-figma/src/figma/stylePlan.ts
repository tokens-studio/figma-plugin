import { processBatches } from '@/utils/processBatches';

type StyleIdentity = { id: string; name: string };
type StyleToken = { name: string; path: string; styleId: string };
type StyleOptions = { shouldCreate?: boolean; shouldRename?: boolean };

export type StyleOperation = {
  action: 'create' | 'rename' | 'update' | 'skip';
  styleId?: string;
  path: string;
  // Several tokens can share an export path after prefix removal. Keep all references.
  tokens: string[];
};

function normalizePath(path: string) {
  return path.split('/').map((part) => part.trim()).join('/');
}

// Pure identity reconciliation for a single style kind. No document reads or writes.
// "update" means refresh the contents through the kind-specific writer, not a forced rename.
export function planStyles(
  tokens: readonly StyleToken[],
  styles: readonly StyleIdentity[],
  { shouldCreate, shouldRename }: StyleOptions = {},
): StyleOperation[] {
  const byId = new Map(styles.map((style) => [style.id, style]));
  const byPath = new Map(styles.map((style) => [normalizePath(style.name), style]));
  // Reserve destinations before resolving unlinked tokens, even if they precede the rename.
  if (shouldCreate && shouldRename) {
    for (const token of tokens) {
      const linked = byId.get(token.styleId);
      const path = normalizePath(token.path);
      if (linked && !byPath.has(path)) byPath.set(path, linked);
    }
  }
  const operations = new Map<string, StyleOperation>();

  for (const token of tokens) {
    const linked = byId.get(token.styleId);
    const path = normalizePath(token.path);
    const style = linked ?? byPath.get(path);
    const key = style ? `id:${style.id}` : `path:${path}`;
    let operation = operations.get(key);
    if (!operation) {
      let action: StyleOperation['action'] = 'update';
      if (!style) action = shouldCreate ? 'create' : 'skip';
      operation = {
        action, styleId: style?.id, path: style?.name ?? token.path, tokens: [],
      };
      operations.set(key, operation);
    }
    if (linked && shouldRename) {
      operation.path = token.path;
      operation.action = linked.name === token.path ? 'update' : 'rename';
    }
    operation.tokens.push(token.name);
  }

  return Array.from(operations.values());
}

export async function reconcileStyles<Style extends StyleIdentity>(
  tokens: readonly StyleToken[],
  styles: readonly Style[],
  options: StyleOptions & {
    create: () => Style;
    write: (style: Style, token: string) => Promise<void>;
    onProgress?: (completed: number) => void;
    checkActive?: () => void;
  },
) {
  const operations = planStyles(tokens, styles, options);
  const byId = new Map(styles.map((style) => [style.id, style]));
  const references = new Map<string, string>();
  let completed = 0;
  await processBatches(operations, 50, async (operation) => {
    options.checkActive?.();
    completed += operation.tokens.length;
    if (operation.action === 'skip') return;
    const style = operation.action === 'create' ? options.create() : byId.get(operation.styleId!)!;
    if (operation.action === 'create' || operation.action === 'rename') style.name = operation.path;

    // Different tokens can contribute different fields, so serialize writes within a style.
    for (const name of operation.tokens) {
      options.checkActive?.();
      references.set(name, style.id);
      await options.write(style, name);
    }
  }, () => {
    options.onProgress?.(completed);
    completed = 0;
  });
  return Object.fromEntries(references);
}

// A token name can map to a different style in each exported theme.
export function planStyleRemovals<T extends { id: string }>(styles: readonly T[], used: Iterable<string>) {
  const protectedIds = new Set(used);
  return styles.filter((style) => !protectedIds.has(style.id));
}
