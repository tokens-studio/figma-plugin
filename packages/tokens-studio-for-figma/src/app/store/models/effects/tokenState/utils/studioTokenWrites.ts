import type { RematchDispatch } from '@rematch/core';
import type { RootModel } from '@/types/RootModel';
import type { RootState } from '@/app/store';
import { store } from '@/app/store';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { pushToTokensStudioOAuth } from '@/app/store/providers/tokens-studio/tokensStudioOAuth';
import {
  enqueueStudioWrite, requestStudioPull, resolvePlaceholder, unlessRefused,
} from '@/app/store/providers/tokens-studio/studioWrites';
import {
  findLocalToken, findLocalTokenSet, forgetLocalToken, forgetLocalTokenSet, localTokenAt, localTokenSetName,
  newLocalToken, newLocalTokenSet, renameLocalToken, renameLocalTokenSet,
} from '@/app/store/providers/tokens-studio/studioPlaceholders';
import type { SingleToken } from '@/types/tokens';

// Token and token set writes to Tokens Studio. The reducer has already changed the plugin's state; these send
// the change after the writes before it (see studioWrites) and take a refused create or reorder back out.

type Dispatch = RematchDispatch<RootModel>;

/** Saves the plugin's state, with a refused change taken back out, to the Figma document. Sends nothing to Studio. */
const saveDocument = (dispatch: Dispatch) => dispatch.tokenState.updateDocument({ updateRemote: false, shouldUpdateNodes: false });

export function studioContext(rootState: RootState) {
  const { api } = rootState.uiState;
  return api?.provider === StorageProviderType.TOKENS_STUDIO_OAUTH ? api as any : null;
}

/** False once the plugin shows another project or branch than the write was made in. */
const stillOn = (context: any) => () => {
  // A model set up without the app's store has nothing that switches the project.
  if (!store) return true;
  const api = store.getState().uiState.api as any;
  return api?.id === context.id && api?.branch === context.branch;
};

/**
 * The Studio id of a set, for a write about to be sent. `local` is the set's placeholder when the write was made:
 * a set created since the write's state was read, by the plugin or with a Simple view mode or collection, has an
 * id only once Studio answered. Throws DependencyFailedError when Studio refused to create the set.
 */
function setId(rootState: RootState, set: string, local = findLocalTokenSet(set)): string | undefined {
  return (rootState.tokenState.tokenSetMetadata[set] as any)?.id ?? (local ? resolvePlaceholder(local) : undefined);
}

function tokenData(token: SingleToken) {
  return {
    name: token.name,
    value: token.value,
    type: token.type,
    description: token.description,
    $deprecated: (token as any).$deprecated || null,
  };
}

/** A token the reducer just created. Taken back out when Studio refuses it. */
export function createStudioToken(dispatch: Dispatch, rootState: RootState, parent: string, name: string) {
  const context = studioContext(rootState);
  const token = rootState.tokenState.tokens[parent]?.find((t) => t.name === name);
  if (!context || !token) return Promise.resolve(false);
  const localSet = findLocalTokenSet(parent);
  const placeholder = newLocalToken(parent, name);
  return enqueueStudioWrite({
    failure: `Couldn't create token "${name}"`,
    creates: [placeholder],
    send: async () => {
      // Studio refused the new set the token is in. That was reported, and the set went with its tokens.
      const tokenSet = unlessRefused(() => setId(rootState, parent, localSet));
      if (!tokenSet) return null;
      return pushToTokensStudioOAuth({
        context,
        action: 'CREATE_TOKEN',
        data: { ...tokenData(token), token_set_id: tokenSet.value },
        rethrowErrors: true,
      });
    },
    confirm: (result: any) => (result?.data?.id ? { [placeholder]: result.data.id } : undefined),
    // The token may have been renamed, or moved with its set, since.
    record: (result: any) => {
      const at = localTokenAt(placeholder);
      if (at && result?.data?.id) dispatch.tokenState.setStudioTokenId({ ...at, id: result.data.id });
    },
    revert: () => {
      const at = localTokenAt(placeholder);
      if (at) dispatch.tokenState.removeStudioToken(at);
      saveDocument(dispatch);
    },
    stillCurrent: stillOn(context),
  });
}

/** An edited token. Sent as a create when Studio has no id for it. */
export function editStudioToken(dispatch: Dispatch, rootState: RootState, parent: string, name: string, oldName?: string) {
  const context = studioContext(rootState);
  const token = rootState.tokenState.tokens[parent]?.find((t) => t.name === name);
  if (!context || !token) return Promise.resolve(false);
  const local = findLocalToken(parent, oldName ?? name);
  if (local && oldName && oldName !== name) renameLocalToken(parent, oldName, name);
  const localSet = findLocalTokenSet(parent);
  return enqueueStudioWrite({
    failure: `Couldn't update token "${name}"`,
    send: async () => {
      // Studio refused to create the token or its set. That was reported, and the token was taken back out.
      const ids = unlessRefused(() => ({
        id: (token.$extensions as any)?.id ?? (local ? resolvePlaceholder(local) : undefined),
        tokenSetId: setId(rootState, parent, localSet),
      }));
      if (!ids) return null;
      return pushToTokensStudioOAuth({
        context,
        action: ids.value.id ? 'EDIT_TOKEN' : 'CREATE_TOKEN',
        data: { ...tokenData(token), id: ids.value.id, token_set_id: ids.value.tokenSetId },
        rethrowErrors: true,
      });
    },
    record: (result: any) => {
      const id = result?.data?.id;
      const at = local ? localTokenAt(local) : { parent, name };
      if (id && at) dispatch.tokenState.setStudioTokenId({ ...at, id });
    },
    // The reducer replaced the token's earlier value: a pull brings back what Studio kept.
    pullOnRefusal: true,
    stillCurrent: stillOn(context),
  });
}

export function deleteStudioToken(rootState: RootState, parent: string, name: string, id: string | undefined, successCallback?: () => void) {
  const context = studioContext(rootState);
  if (!context) return Promise.resolve(false);
  const local = findLocalToken(parent, name);
  if (local) forgetLocalToken(local);
  return enqueueStudioWrite({
    failure: `Couldn't delete token "${name}"`,
    send: async () => {
      // Studio never got the token: there is nothing to delete.
      const studioTokenId = unlessRefused(() => id ?? (local ? resolvePlaceholder(local) : undefined))?.value;
      if (!studioTokenId) return {};
      return pushToTokensStudioOAuth({
        context, action: 'DELETE_TOKEN', data: { id: studioTokenId }, successCallback, rethrowErrors: true,
      });
    },
    // The reducer removed the token: a pull brings it back.
    pullOnRefusal: true,
    stillCurrent: stillOn(context),
  });
}

/** A token set the reducer just created. Taken back out, with its tokens, when Studio refuses it. */
export function createStudioTokenSet(dispatch: Dispatch, rootState: RootState, name: string) {
  const context = studioContext(rootState);
  if (!context) return Promise.resolve(false);
  const placeholder = newLocalTokenSet(name);
  return enqueueStudioWrite({
    failure: `Couldn't create token set "${name}"`,
    creates: [placeholder],
    send: () => pushToTokensStudioOAuth({
      context, action: 'CREATE_TOKEN_SET', data: { name }, rethrowErrors: true,
    }),
    confirm: (result: any) => (result?.data?.id ? { [placeholder]: result.data.id } : undefined),
    // The set may have been renamed since.
    record: (result: any) => {
      const current = localTokenSetName(placeholder);
      if (current && result?.data?.id) dispatch.tokenState.setStudioTokenSetId({ name: current, id: result.data.id });
    },
    revert: () => {
      const current = localTokenSetName(placeholder);
      if (current) dispatch.tokenState.removeStudioTokenSet(current);
      saveDocument(dispatch);
    },
    stillCurrent: stillOn(context),
  });
}

/** A write to a token set that Studio may not have confirmed yet: renaming or deleting it. */
export function updateStudioTokenSet(rootState: RootState, name: string, action: 'UPDATE_TOKEN_SET' | 'DELETE_TOKEN_SET', data: Record<string, unknown> = {}) {
  const context = studioContext(rootState);
  if (!context) return Promise.resolve(false);
  const local = findLocalTokenSet(name);
  if (local && action === 'DELETE_TOKEN_SET') forgetLocalTokenSet(local);
  if (action === 'UPDATE_TOKEN_SET' && typeof data.name === 'string') renameLocalTokenSet(name, data.name);
  return enqueueStudioWrite({
    failure: action === 'DELETE_TOKEN_SET' ? `Couldn't delete token set "${name}"` : `Couldn't update token set "${name}"`,
    send: async () => {
      // Studio never got the set: there is nothing to change.
      const id = unlessRefused(() => setId(rootState, name, local))?.value;
      if (!id) return {};
      return pushToTokensStudioOAuth({
        context, action, data: { ...data, id }, rethrowErrors: true,
      });
    },
    // The reducer renamed or removed the set: a pull brings back what Studio kept.
    pullOnRefusal: true,
    stillCurrent: stillOn(context),
  });
}

/** How many of a reorder's requests are on their way at once. A project can have hundreds of sets. */
export const REORDER_CONCURRENCY = 4;

/**
 * Sends the requests, `concurrency` at a time, and stops sending at the first one that fails: Studio refused it, or
 * didn't answer in time. A refusal takes the whole change back out, and when the user may not change the project (403)
 * or isn't signed in (401), every other request would be refused too. After a timeout the plugin pulls the project to
 * see what Studio kept. Requests already on their way are waited for. `saved` counts those Studio took.
 */
export async function sendUntilRefused(
  sends: (() => Promise<unknown>)[],
  concurrency: number,
): Promise<{ saved: number; refusal?: { error: unknown } }> {
  let next = 0;
  let saved = 0;
  let refusal: { error: unknown } | undefined;
  const worker = async () => {
    while (!refusal && next < sends.length) {
      const send = sends[next];
      next += 1;
      try {
        // eslint-disable-next-line no-await-in-loop
        await send();
        saved += 1;
      } catch (error) {
        if (!refusal) refusal = { error };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, sends.length) }, worker));
  return { saved, refusal };
}

/**
 * The reducer just put the sets in this order. Studio takes one request per set, so a refusal can leave some
 * sets moved there: the plugin then goes back to its last confirmed order and pulls what Studio has.
 */
export function reorderStudioTokenSets(dispatch: Dispatch, rootState: RootState, order: string[]) {
  const context = studioContext(rootState);
  if (!context) return Promise.resolve(false);
  const localSets = new Map(order.map((name) => [name, findLocalTokenSet(name)]));
  return enqueueStudioWrite({
    failure: 'Couldn\'t reorder token sets',
    rebase: {
      slice: { key: 'tokenSetOrder', write: (value: string[]) => dispatch.tokenState.orderTokenSets(value) },
      change: () => order,
      // The order Studio has: the one the plugin last pulled, or saved since.
      base: rootState.tokenState.remoteData?.metadata?.tokenSetOrder ?? order,
    },
    send: async () => {
      const writes = order.flatMap((name, index) => {
        // A set Studio refused to create was taken back out: the others still move.
        const id = unlessRefused(() => setId(rootState, name, localSets.get(name)))?.value;
        return id ? [() => pushToTokensStudioOAuth({
          context,
          action: 'UPDATE_TOKEN_SET',
          data: { id, order_index: index },
          rethrowErrors: true,
          notifyOnSuccess: false,
        })] : [];
      });
      const { saved, refusal } = await sendUntilRefused(writes, REORDER_CONCURRENCY);
      if (refusal) {
        if (saved) requestStudioPull();
        throw refusal.error;
      }
      return {};
    },
    record: () => {
      dispatch.tokenState.setStudioTokenSetOrder(order);
    },
    // The rebuild without this write has already put the sets back in order.
    revert: () => saveDocument(dispatch),
    stillCurrent: stillOn(context),
  });
}
