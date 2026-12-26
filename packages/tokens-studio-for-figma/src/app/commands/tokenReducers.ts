import { v4 as uuid } from 'uuid';
import type {
  DeleteTokenPayload, DuplicateTokenPayload, DuplicateTokenGroupPayload, RenameTokenGroupPayload, UpdateTokenPayload,
} from '@/types/payloads';
import type { RenameTokensAcrossSetsPayload } from '@/types/payloads/RenameTokensAcrossSets';
import { updateTokenPayloadToSingleToken } from '@/utils/updateTokenPayloadToSingleToken';
import type { TokenState } from '@/app/store/models/tokenState';
import {
  executeTokenCommand, TokenChange, TokenCommand, TokenSets, updateGroupFields,
} from '@/core/commands/tokenCommands';

function run(state: TokenState, command: TokenCommand): TokenState {
  const tokens = executeTokenCommand(state.tokens, command);
  return tokens === state.tokens ? state : { ...state, tokens, groups: updateGroupFields(state.groups, command, tokens) };
}

export type ReplayPayload = { groups?: TokenState['groups']; tokens: TokenSets; changes: TokenChange[] };

export const tokenReducers = {
  createToken: (state: TokenState, data: UpdateTokenPayload) => run(state, {
    kind: 'create', parent: data.parent, token: updateTokenPayloadToSingleToken(data, uuid()),
  }),
  editToken: (state: TokenState, data: UpdateTokenPayload) => run(state, {
    kind: 'edit', parent: data.parent, oldName: data.oldName, token: updateTokenPayloadToSingleToken(data),
  }),
  deleteToken: (state: TokenState, { parent, path }: DeleteTokenPayload) => run(state, { kind: 'delete', parent, path }),
  deleteDuplicateTokens: (state: TokenState, { parent, path, index }: DeleteTokenPayload) => run(state, {
    kind: 'delete', parent, path, keepIndex: index,
  }),
  duplicateToken: (state: TokenState, data: DuplicateTokenPayload) => {
    const {
      parent, oldName, newName, tokenSets = [parent],
    } = data;
    const copies = Object.fromEntries(tokenSets.map((set) => [
      set, updateTokenPayloadToSingleToken({ ...data, name: newName } as UpdateTokenPayload, uuid()),
    ]));
    return run(state, {
      kind: 'duplicate', parent, oldName, copies,
    });
  },
  renameTokenGroup: (state: TokenState, data: RenameTokenGroupPayload) => run(state, { ...data, kind: 'renameGroup' }),
  duplicateTokenGroup: (state: TokenState, data: DuplicateTokenGroupPayload) => run(state, { ...data, kind: 'duplicateGroup' }),
  renameTokenAcrossSets: (state: TokenState, data: RenameTokensAcrossSetsPayload) => run(state, { ...data, kind: 'rename' }),
  replayTokenChanges: (state: TokenState, { tokens, groups }: ReplayPayload): TokenState => ({ ...state, tokens, groups }),
};
