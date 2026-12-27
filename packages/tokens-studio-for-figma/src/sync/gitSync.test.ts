import { StorageProviderType } from '@/constants/StorageProviderType';
import { TokenTypes } from '@/constants/TokenTypes';
import {
  compareGitSnapshots, pullGit, pushGit, revisionChanged,
} from './gitSync';

const snapshot = (value: string) => ({
  tokens: { colors: [{ name: 'primary', type: TokenTypes.COLOR as const, value }] },
  themes: [],
  metadata: { tokenSetOrder: ['colors'] },
});
const base = snapshot('#fff');
const local = snapshot('#000');
const remote = snapshot('#aaa');
const context = {
  provider: StorageProviderType.GITHUB, id: 'team/repo', filePath: 'data', branch: 'main', name: 'Test', internalId: 'id', secret: '',
} as const;
const request = {
  context,
  branch: 'main',
  base,
  local,
  remoteChanged: true,
  multiFileEnabled: true,
  options: { storeTokenIdInJsonEditor: false },
  changes: { tokens: local.tokens, themes: [], metadata: null },
};

function client() {
  return {
    selectBranch: jest.fn(),
    retrieve: jest.fn().mockResolvedValue({ ...remote, status: 'success' }),
    save: jest.fn().mockResolvedValue(true),
    saveOptimized: jest.fn().mockResolvedValue(true),
    getCommitSha: jest.fn().mockResolvedValue('new'),
    getLatestCommitDate: jest.fn().mockResolvedValue(new Date(10)),
  };
}

describe('Git reconciliation', () => {
  it('does not acknowledge an unseen commit that lands during a pull', async () => {
    const storage = client();
    storage.getCommitSha.mockResolvedValue('before');
    storage.retrieve.mockImplementation(async () => {
      storage.getCommitSha.mockResolvedValue('after');
      return { status: 'success', ...base };
    });
    const pulled = await pullGit(storage, context.provider);
    expect(pulled).toMatchObject({ commitSha: 'before' });
  });

  it('distinguishes local, remote, overlapping and identical changes', () => {
    expect(compareGitSnapshots(base, local, base).outgoing).toEqual(['colors']);
    expect(compareGitSnapshots(base, base, remote).incoming).toEqual(['colors']);
    expect(compareGitSnapshots(base, local, remote).conflicts).toEqual(['colors']);
    expect(compareGitSnapshots(base, local, local)).toEqual({ incoming: [], outgoing: [], conflicts: [] });
  });

  it('detects upstream group-only edits and writes local group-only edits', async () => {
    const edited = { ...base, groups: { colors: [{ path: '', fields: { $description: 'Palette' } }] } };
    expect(compareGitSnapshots(base, base, edited).incoming).toEqual(['colors']);
    const storage = client();
    const changes = { tokens: {}, themes: [], metadata: null };
    await pushGit(storage, {
      ...request, changes, remoteChanged: false, local: edited,
    });
    expect(storage.saveOptimized).toHaveBeenCalledWith(edited, request.options, { ...changes, extraSets: ['colors'] });
  });

  it('preserves empty sets, deletes, themes and order as distinct changes', () => {
    const theirs = {
      tokens: { empty: [] },
      themes: [{ id: 'light', name: 'Light', selectedTokenSets: {} }],
      metadata: { tokenSetOrder: ['empty'] },
    };
    expect(compareGitSnapshots(base, local, theirs)).toEqual({
      conflicts: ['colors'], incoming: ['empty', '$themes', '$metadata'], outgoing: [],
    });
  });

  it.each([base, local])('protects remote-only edits as well as conflicts (case %#)', async (ours) => {
    const storage = client();
    const result = await pushGit(storage, { ...request, local: ours });
    expect(result).toMatchObject({ status: 'failure', errorMessage: expect.stringContaining('colors') });
    expect(storage.saveOptimized).not.toHaveBeenCalled();
    expect(storage.save).not.toHaveBeenCalled();
    expect(storage.getCommitSha).not.toHaveBeenCalled();
  });

  it.each([null, { status: 'failure', errorMessage: 'offline' }])('does not overwrite a missing or unreadable target (case %#)', async (result) => {
    const storage = client();
    storage.retrieve.mockResolvedValue(result);
    expect((await pushGit(storage, request)).status).toBe('failure');
    expect(storage.saveOptimized).not.toHaveBeenCalled();
    expect(storage.save).not.toHaveBeenCalled();
  });

  it('allows unrelated commits and updates the revision after writing', async () => {
    const storage = client();
    storage.retrieve.mockResolvedValue({ ...base, status: 'success' });
    expect(await pushGit(storage, request)).toEqual({ status: 'success', revision: { commitSha: 'new' } });
    expect(storage.retrieve).toHaveBeenCalledWith({ preserveFormat: true });
    expect(storage.saveOptimized).toHaveBeenCalledWith(local, request.options, request.changes);
  });

  it.each([{ branch: 'new-branch' }, { remoteChanged: false }])('avoids comparing to a different branch or reading on an ordinary push (%p)', async (options) => {
    const storage = client();
    expect((await pushGit(storage, { ...request, ...options })).status).toBe('success');
    expect(storage.retrieve).not.toHaveBeenCalled();
  });

  it('uses a full save for GitLab and fails if the provider refuses the write', async () => {
    const storage = client();
    storage.save.mockResolvedValue(false);
    const gitlab = { ...context, provider: StorageProviderType.GITLAB } as const;
    expect((await pushGit(storage, { ...request, context: gitlab, remoteChanged: false })).status).toBe('failure');
    expect(storage.save).toHaveBeenCalledWith(local, request.options);
    expect(storage.saveOptimized).not.toHaveBeenCalled();
    expect(storage.getLatestCommitDate).not.toHaveBeenCalled();
  });

  it('checks the accepted revision even before the next poll', async () => {
    const storage = client();
    const result = await pushGit(storage, {
      ...request, verifyBase: true, remoteChanged: false, context: { ...context, commitSha: 'old' },
    });
    expect(result.status).toBe('failure');
    expect(storage.retrieve).toHaveBeenCalledTimes(1);
    expect(storage.saveOptimized).not.toHaveBeenCalled();
  });

  it('skips file reads for an unchanged accepted revision', async () => {
    const storage = client();
    const result = await pushGit(storage, {
      ...request, verifyBase: true, remoteChanged: false, context: { ...context, commitSha: 'new' },
    });
    expect(result.status).toBe('success');
    expect(storage.retrieve).not.toHaveBeenCalled();
  });

  it('compares content when no revision API is available', async () => {
    const storage = client();
    const result = await pushGit(storage, {
      ...request, verifyBase: true, remoteChanged: false, context: { ...context, provider: StorageProviderType.ADO, baseUrl: 'test' },
    });
    expect(result.status).toBe('failure');
    expect(storage.save).not.toHaveBeenCalled();
  });

  it('uses provider-specific revision comparisons', async () => {
    const storage = client();
    expect(await revisionChanged(storage, { ...context, commitSha: 'old' })).toBe(true);
    expect(await revisionChanged(storage, { ...context, provider: StorageProviderType.GITLAB, commitDate: new Date(20) })).toBe(false);
    expect(await revisionChanged(storage, { ...context, provider: StorageProviderType.ADO, baseUrl: 'test' })).toBe(false);
    expect(storage.getCommitSha).toHaveBeenCalledTimes(1);
    expect(storage.getLatestCommitDate).toHaveBeenCalledTimes(1);
  });
});

it('acknowledges identical files without creating a commit', async () => {
  const storage = client();
  storage.retrieve.mockResolvedValue({ ...local, status: 'success' });
  expect((await pushGit(storage, request)).status).toBe('success');
  expect(storage.save).not.toHaveBeenCalled();
  expect(storage.saveOptimized).not.toHaveBeenCalled();
});
