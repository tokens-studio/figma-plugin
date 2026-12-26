type VariableIdentity = Pick<Variable, 'id' | 'key' | 'name' | 'remote' | 'variableCollectionId'>;
type VariableTarget = { path: string; variableId?: string };

export type VariableOperation<V> = {
  action: 'create' | 'update' | 'rename' | 'reuse' | 'skip';
  variable?: V;
  path: string;
};

// One operation per token, in input order. The caller supplies the collection and
// (for extensions) its inherited variables. A path is only unique in that scope.
export function planVariables<V extends VariableIdentity>(
  tokens: readonly VariableTarget[],
  variables: readonly V[],
  { collectionId, extended = false, rename = false }: { collectionId: string; extended?: boolean; rename?: boolean },
): VariableOperation<V>[] {
  const keys = new Map<string, V>();
  const ids = new Map<string, V>();
  const paths = new Map<string, V>();
  variables.forEach((variable) => {
    const local = variable.variableCollectionId === collectionId;
    if (variable.remote || (!local && variable.variableCollectionId && !extended)) return;
    keys.set(variable.key, variable);
    ids.set(variable.id, variable);
    if (local || (extended && !paths.has(variable.name))) paths.set(variable.name, variable);
  });
  const projected = new Map<V, string>();
  const created = new Set<string>();
  return tokens.map(({ variableId, path }) => {
    const linked = variableId ? keys.get(variableId) ?? ids.get(variableId) : undefined;
    const variable = linked ?? paths.get(path);
    if (variable) {
      const name = projected.get(variable) ?? variable.name;
      if (rename && name !== path) {
        if (paths.get(name) === variable) paths.delete(name);
        projected.set(variable, path);
        paths.set(path, variable);
        return { action: 'rename', variable, path };
      }
      return { action: 'update', variable, path };
    }
    if (extended) return { action: 'skip', path };
    if (created.has(path)) return { action: 'reuse', path };
    created.add(path);
    return { action: 'create', path };
  });
}
