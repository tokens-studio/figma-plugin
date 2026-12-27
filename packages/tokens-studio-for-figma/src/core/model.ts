import { TokenSetStatus } from '@/constants/TokenSetStatus';
import type { SingleToken } from '@/types/tokens';
import type { ThemeObject } from '@/types';
import { applyCommand, DocumentState } from './commands/document';
import type { TokenCommand } from './commands/tokenCommands';
import { readDocument, writeDocument } from './formats/document';
import { TokenEngine, ResolutionContext } from './TokenEngine';

export type TokenId = string;
export type Token = {
  id: TokenId;
  setId: string;
  path: string[];
  type: SingleToken['type'];
  value: SingleToken['value'];
  description?: string;
  extensions?: SingleToken['$extensions'];
};

type Diagnostic = { kind: 'cycle' | 'unresolved' | 'missing'; name: string };
export type ResolvedToken = {
  tokenId: TokenId;
  value: SingleToken['value'];
  dependencies: TokenId[];
  diagnostics: Diagnostic[];
};

// Two iterative passes identify strongly connected components. A dependent of a
// cycle can fail resolution without being a member of that cycle.
function cycleMembers(rows: Map<TokenId, ResolvedToken>, incoming: Map<TokenId, Set<TokenId>>) {
  const members = new Set<string>();
  const visited = new Set<string>();
  const order: string[] = [];
  rows.forEach((_, id) => {
    if (visited.has(id)) return;
    const stack = [{ id, next: 0 }];
    visited.add(id);
    while (stack.length) {
      const frame = stack[stack.length - 1];
      const dependency = rows.get(frame.id)?.dependencies[frame.next];
      frame.next += 1;
      if (dependency === undefined) {
        order.push(frame.id);
        stack.pop();
      } else if (!visited.has(dependency)) {
        stack.push({ id: dependency, next: 0 });
        visited.add(dependency);
      }
    }
  });
  order.reverse().forEach((id) => {
    if (!visited.delete(id)) return;
    const component = new Set([id]);
    for (const name of component) {
      incoming.get(name)?.forEach((owner) => {
        if (visited.delete(owner)) component.add(owner);
      });
    }
    if (component.size > 1 || incoming.get(id)?.has(id)) component.forEach((key) => members.add(key));
  });
  return members;
}

// Keep the original ordered rows as the serialization backing. Identity is scoped to
// a set since copied sets and imported themes can share the same Studio ID.
export class TokenDocumentStore {
  readonly byId = new Map<TokenId, Token>();

  private names = new Map<string, Map<string, Token>>();

  static read(input: Parameters<typeof readDocument>[0], themes: ThemeObject[] = []) {
    const { sets, ...settings } = readDocument(input);
    return new TokenDocumentStore({ tokens: sets, ...settings, themes });
  }

  constructor(readonly state: DocumentState, previousIds?: Map<SingleToken, string>) {
    for (const [setId, rows] of Object.entries(state.tokens)) {
      const byName = new Map<string, Token>();
      this.names.set(setId, byName);
      for (const row of rows) {
        const {
          name, type, value, description, $extensions: extensions,
        } = row;
        const external = extensions?.id ?? extensions?.['studio.tokens']?.id;
        const base = previousIds?.get(row) ?? JSON.stringify([setId, external ? 'id' : 'path', external || name]);
        let id = base;
        let occurrence = 1;
        while (this.byId.has(id)) {
          id = `${base}#${occurrence}`;
          occurrence += 1;
        }
        const token = {
          id, setId, path: name.split('.'), type, value, description, extensions,
        };
        this.byId.set(id, token);
        byName.set(name, token);
      }
    }
  }

  write(options?: Parameters<typeof writeDocument>[1]) {
    const { tokens, formats = {}, groups } = this.state;
    return writeDocument({ sets: tokens, formats, groups }, options);
  }

  get(set: string, name: string) {
    return this.names.get(set)?.get(name);
  }

  execute(command: TokenCommand) {
    const next = applyCommand(this.state, command);
    if (next === this.state) return this;
    const ids = new Map<SingleToken, string>();
    const keys = this.byId.keys();
    for (const [set, rows] of Object.entries(this.state.tokens)) {
      const updated = next.tokens[set];
      rows.forEach((row, i) => ids.set(updated.length === rows.length ? updated[i] : row, keys.next().value));
    }
    return new TokenDocumentStore(next, ids);
  }

  rename(id: TokenId, path: string[]) {
    const token = this.byId.get(id);
    if (!token || !path.length || path.some((part) => !part)) return this;
    const oldName = token.path.join('.');
    const newName = path.join('.');
    if (this.get(token.setId, newName) || this.state.tokens[token.setId].filter((row) => row.name === oldName).length !== 1) return this;
    return this.execute({
      kind: 'rename', type: token.type, tokenSets: [token.setId], oldName, newName,
    });
  }

  inspect(context: ResolutionContext, engine = new TokenEngine()) {
    const resolved = engine.resolve(this.state.tokens, context);
    const active = new Map<string, Token>();
    for (const row of resolved) {
      const token = this.get(row.internal__Parent ?? '', row.name);
      if (token) active.set(row.name, token);
    }
    const visible = (set: string) => set === context.activeSet || context.usedSets[set] === TokenSetStatus.ENABLED
      || context.usedSets[set] === TokenSetStatus.SOURCE;
    const results = new Map<TokenId, ResolvedToken>();
    const incoming = new Map<TokenId, Set<TokenId>>();
    resolved.forEach((row) => {
      const token = active.get(row.name);
      if (!token) return;
      const diagnostics: Diagnostic[] = [];
      const dependencies: string[] = [];
      for (const name of engine.references(row.name)) {
        const target = active.get(name);
        if (target) {
          dependencies.push(target.id);
          const owners = incoming.get(target.id) ?? new Set();
          owners.add(token.id);
          incoming.set(target.id, owners);
        } else if (row.failedToResolve) {
          diagnostics.push({ kind: 'missing', name });
        }
      }
      if (row.failedToResolve && !diagnostics.length) diagnostics.push({ kind: 'unresolved', name: row.name });
      results.set(token.id, {
        tokenId: token.id, value: row.value, dependencies, diagnostics,
      });
    });
    for (const id of cycleMembers(results, incoming)) {
      const result = results.get(id)!;
      result.diagnostics = result.diagnostics.filter(({ kind }) => kind !== 'unresolved');
      result.diagnostics.push({ kind: 'cycle', name: this.byId.get(id)!.path.join('.') });
    }
    return {
      results,
      unreferenced: Array.from(active.values()).filter(({ id, setId }) => visible(setId) && !incoming.has(id)),
      affectedBy: (id: TokenId) => {
        const ids = new Set([id]);
        for (const current of ids) incoming.get(current)?.forEach((owner) => ids.add(owner));
        ids.delete(id);
        return Array.from(ids, (key) => this.byId.get(key)!).filter(({ setId }) => visible(setId));
      },
    };
  }
}
