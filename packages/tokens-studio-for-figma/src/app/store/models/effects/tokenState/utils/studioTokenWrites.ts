import type { RematchDispatch } from '@rematch/core';
import type { RootModel } from '@/types/RootModel';
import type { RootState } from '@/app/store';
import { store } from '@/app/store';
import { StorageProviderType } from '@/constants/StorageProviderType';
import { pushToTokensStudioOAuth } from '@/app/store/providers/tokens-studio/tokensStudioOAuth';
import {
  DependencyFailedError, enqueueStudioWrite, requestStudioPull, resolvePlaceholder,
} from '@/app/store/providers/tokens-studio/studioWrites';
import { setPlaceholder, tokenPlaceholder } from '@/app/store/providers/tokens-studio/studioPlaceholders';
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
 * The Studio id of a set, for a write about to be sent. A set created since the write's state was read, by the
 * plugin or with a Simple view mode or collection, has a placeholder that resolves once Studio assigned the id.
 */
function setId(rootState: RootState, set: string): string | undefined {
  return (rootState.tokenState.tokenSetMetadata[set] as any)?.id ?? resolvePlaceholder(setPlaceholder(set));
}

function tokenId(token: SingleToken, set: string, ...names: string[]): string | undefined {
  const id = (token.$extensions as any)?.id;
  if (id) return id;
  for (const name of names) {
    const resolved = resolvePlaceholder(tokenPlaceholder(set, name));
    if (resolved) return resolved;
  }
  return undefined;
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
  const placeholder = tokenPlaceholder(parent, name);
  return enqueueStudioWrite({
    failure: `Couldn't create token "${name}"`,
    creates: [placeholder],
    send: () => pushToTokensStudioOAuth({
      context,
      action: 'CREATE_TOKEN',
      data: { ...tokenData(token), token_set_id: setId(rootState, parent) },
      rethrowErrors: true,
    }),
    confirm: (result: any) => (result?.data?.id ? { [placeholder]: result.data.id } : undefined),
    record: (result: any) => {
      if (result?.data?.id) dispatch.tokenState.setStudioTokenId({ parent, name, id: result.data.id });
    },
    revert: () => {
      dispatch.tokenState.removeStudioToken({ parent, name });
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
  return enqueueStudioWrite({
    failure: `Couldn't update token "${name}"`,
    send: () => {
      const id = tokenId(token, parent, oldName ?? name, name);
      return pushToTokensStudioOAuth({
        context,
        action: id ? 'EDIT_TOKEN' : 'CREATE_TOKEN',
        data: { ...tokenData(token), id, token_set_id: setId(rootState, parent) },
      });
    },
    // Records the id under the token's current name, which differs from the one it was created with after a rename.
    record: (result: any) => {
      const id = result?.data?.id;
      if (id) dispatch.tokenState.setStudioTokenId({ parent, name, id });
    },
    stillCurrent: stillOn(context),
  });
}

export function deleteStudioToken(rootState: RootState, parent: string, name: string, id: string | undefined, successCallback?: () => void) {
  const context = studioContext(rootState);
  if (!context) return Promise.resolve(false);
  return enqueueStudioWrite({
    failure: `Couldn't delete token "${name}"`,
    send: async () => {
      let studioTokenId = id;
      try {
        studioTokenId ??= resolvePlaceholder(tokenPlaceholder(parent, name));
      } catch (error) {
        // Studio never got the token: there is nothing to delete.
        if (error instanceof DependencyFailedError) return {};
        throw error;
      }
      if (!studioTokenId) return {};
      return pushToTokensStudioOAuth({
        context, action: 'DELETE_TOKEN', data: { id: studioTokenId }, successCallback,
      });
    },
    stillCurrent: stillOn(context),
  });
}

/** A token set the reducer just created. Taken back out, with its tokens, when Studio refuses it. */
export function createStudioTokenSet(dispatch: Dispatch, rootState: RootState, name: string) {
  const context = studioContext(rootState);
  if (!context) return Promise.resolve(false);
  const placeholder = setPlaceholder(name);
  return enqueueStudioWrite({
    failure: `Couldn't create token set "${name}"`,
    creates: [placeholder],
    send: () => pushToTokensStudioOAuth({
      context, action: 'CREATE_TOKEN_SET', data: { name }, rethrowErrors: true,
    }),
    confirm: (result: any) => (result?.data?.id ? { [placeholder]: result.data.id } : undefined),
    record: (result: any) => {
      if (result?.data?.id) dispatch.tokenState.setStudioTokenSetId({ name, id: result.data.id });
    },
    revert: () => {
      dispatch.tokenState.removeStudioTokenSet(name);
      saveDocument(dispatch);
    },
    stillCurrent: stillOn(context),
  });
}

/** A write to a token set that Studio may not have confirmed yet: renaming or deleting it. */
export function updateStudioTokenSet(rootState: RootState, name: string, action: 'UPDATE_TOKEN_SET' | 'DELETE_TOKEN_SET', data: Record<string, unknown> = {}) {
  const context = studioContext(rootState);
  if (!context) return Promise.resolve(false);
  return enqueueStudioWrite({
    failure: action === 'DELETE_TOKEN_SET' ? `Couldn't delete token set "${name}"` : `Couldn't update token set "${name}"`,
    send: async () => {
      let id: string | undefined;
      try {
        id = setId(rootState, name);
      } catch (error) {
        // Studio never got the set: there is nothing to change.
        if (error instanceof DependencyFailedError) return {};
        throw error;
      }
      if (!id) return {};
      return pushToTokensStudioOAuth({ context, action, data: { ...data, id } });
    },
    stillCurrent: stillOn(context),
  });
}

/**
 * The reducer just put the sets in this order. Studio takes one request per set, so a refusal can leave some
 * sets moved there: the plugin then goes back to its last confirmed order and pulls what Studio has.
 */
export function reorderStudioTokenSets(dispatch: Dispatch, rootState: RootState, order: string[]) {
  const context = studioContext(rootState);
  if (!context) return Promise.resolve(false);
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
        const id = setId(rootState, name);
        return id ? [pushToTokensStudioOAuth({
          context,
          action: 'UPDATE_TOKEN_SET',
          data: { id, order_index: index },
          rethrowErrors: true,
          notifyOnSuccess: false,
        })] : [];
      });
      const results = await Promise.allSettled(writes);
      const refusal = results.find((result): result is PromiseRejectedResult => result.status === 'rejected');
      if (refusal) {
        if (results.some((result) => result.status === 'fulfilled')) requestStudioPull();
        throw refusal.reason;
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
