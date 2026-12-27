import { v4 as uuid } from 'uuid';
import type { DocumentPatch } from './documentHistory';
import type {
  DeleteTokenGroupPayload, DeleteTokenPayload, DuplicateTokenPayload, DuplicateTokenGroupPayload, RenameTokenGroupPayload, UpdateTokenPayload,
} from '@/types/payloads';
import type { RenameTokensAcrossSetsPayload } from '@/types/payloads/RenameTokensAcrossSets';
import { updateTokenPayloadToSingleToken } from '@/utils/updateTokenPayloadToSingleToken';
import type { TokenState } from '@/app/store/models/tokenState';
import type { TokenChange, TokenSets } from '@/core/commands/tokenCommands';
import { applyCommand as run } from '@/core/commands/document';

export type ReplayPayload = { patch: DocumentPatch; tokens: TokenSets; changes: TokenChange[] };

export const tokenReducers = {
  createToken: (state: TokenState, data: UpdateTokenPayload) => run(state, {
    kind: 'create', parent: data.parent, token: updateTokenPayloadToSingleToken(data, uuid()),
  }),
  editToken: (state: TokenState, data: UpdateTokenPayload) => run(state, {
    kind: 'edit', parent: data.parent, oldName: data.oldName, token: updateTokenPayloadToSingleToken(data),
  }),
  deleteTokenGroup: (state: TokenState, { parent, path, type }: DeleteTokenGroupPayload) => run(state, {
    kind: 'deleteGroup', parent, oldName: path, type,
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
  replayTokenChanges: (state: TokenState, { tokens, patch }: ReplayPayload): TokenState => ({ ...state, tokens, ...patch }),
};
