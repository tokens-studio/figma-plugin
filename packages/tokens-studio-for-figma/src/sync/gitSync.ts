import { StorageProviderType } from '@/constants/StorageProviderType';
import type { GitStorageSaveOption, GitTokenStorage } from '@/storage/GitTokenStorage';
import type { GithubTokenStorage } from '@/storage/GithubTokenStorage';
import type { GitlabTokenStorage } from '@/storage/GitlabTokenStorage';
import type { ChangedState } from '@/storage/GitSyncOptimizer';
import type { RemoteTokenStorageData } from '@/storage/RemoteTokenStorage';
import type { StorageTypeCredentials } from '@/types/StorageType';
import { isEqual } from '@/utils/isEqual';
import { applyTokenSetOrder } from '@/utils/tokenset';

export type GitCredentials = Extract<StorageTypeCredentials, { filePath: string }>;
type Provider = GitCredentials['provider'];
type Revision = { commitSha?: string; commitDate?: Date };
type Snapshot = RemoteTokenStorageData<unknown>;
type Client = Pick<GitTokenStorage, 'retrieve' | 'save' | 'selectBranch'>
& Partial<Pick<GithubTokenStorage, 'getCommitSha' | 'saveOptimized'> & Pick<GitlabTokenStorage, 'getLatestCommitDate'>>;

export const gitCapabilities = {
  [StorageProviderType.GITHUB]: {
    name: 'GitHub', revision: 'sha', incremental: true, previousBranch: false,
  },
  [StorageProviderType.GITLAB]: {
    name: 'GitLab', revision: 'date', incremental: false, previousBranch: true,
  },
  [StorageProviderType.ADO]: {
    name: 'ADO', revision: null, incremental: false, previousBranch: true,
  },
  [StorageProviderType.BITBUCKET]: {
    name: 'Bitbucket', revision: null, incremental: false, previousBranch: false,
  },
} as const;

export async function readRevision(client: Client, provider: Provider): Promise<Revision> {
  const { revision } = gitCapabilities[provider];
  if (revision === 'sha') {
    const commitSha = await client.getCommitSha?.();
    if (commitSha) return { commitSha };
  }
  if (revision === 'date') {
    const commitDate = await client.getLatestCommitDate?.();
    if (commitDate) return { commitDate };
  }
  return {};
}

export async function revisionChanged(client: Client, context: GitCredentials) {
  const { commitSha, commitDate } = await readRevision(client, context.provider);
  if (context.provider === StorageProviderType.GITHUB) return !!commitSha && !!context.commitSha && context.commitSha !== commitSha;
  return context.provider === StorageProviderType.GITLAB && !!commitDate && !!context.commitDate && new Date(commitDate) > new Date(context.commitDate);
}

export async function pullGit(client: Client, provider: Provider) {
  const content = await client.retrieve();
  if (!content || content.status === 'failure') return content;
  return {
    ...content,
    tokens: applyTokenSetOrder(content.tokens, content.metadata?.tokenSetOrder ?? Object.keys(content.tokens)),
    ...await readRevision(client, provider),
  };
}

// A token set, the theme list and the metadata are independent Git file units.
// Missing sets differ from empty ones. Preserve token and theme order within a file.
export function compareGitSnapshots(base: Snapshot, local: Snapshot, remote: Snapshot) {
  const conflicts: string[] = [];
  const incoming: string[] = [];
  const outgoing: string[] = [];
  function compare(path: string, before: unknown, ours: unknown, theirs: unknown) {
    if (isEqual(ours, theirs)) return;
    if (isEqual(before, theirs)) outgoing.push(path);
    else if (isEqual(before, ours)) incoming.push(path);
    else conflicts.push(path);
  }

  const names = new Set([...Object.keys(base.tokens), ...Object.keys(local.tokens), ...Object.keys(remote.tokens)]);
  const file = (data: Snapshot, name: string) => [data.tokens[name], data.groups?.[name]];
  names.forEach((name) => compare(name, file(base, name), file(local, name), file(remote, name)));
  compare('$themes', base.themes, local.themes, remote.themes);
  const metadata = (data: Snapshot) => data.metadata ?? { tokenSetOrder: Object.keys(data.tokens) };
  compare('$metadata', metadata(base), metadata(local), metadata(remote));
  return { conflicts, incoming, outgoing };
}

type PushRequest = {
  context: GitCredentials;
  branch: string;
  local: Snapshot;
  base: Snapshot;
  remoteChanged: boolean;
  multiFileEnabled: boolean;
  changes: ChangedState;
  options: GitStorageSaveOption;
};

function failure(errorMessage: string) {
  return { status: 'failure', errorMessage } as const;
}

export async function pushGit(client: Client, request: PushRequest) {
  const {
    context, branch, local, base, remoteChanged, multiFileEnabled, changes, options,
  } = request;
  if (branch) client.selectBranch(branch);

  // The revision poll describes the current branch only. A push to a new branch
  // is also how the user can preserve local work before reconciling changes.
  if (remoteChanged && (!branch || branch === context.branch)) {
    const remote = await client.retrieve({ preserveFormat: true });
    if (!remote) return failure('The remote token files are missing. Check the branch and path before pushing.');
    if (remote.status === 'failure') return failure(remote.errorMessage);
    const { conflicts, incoming } = compareGitSnapshots(base, local, remote);
    if (conflicts.length || incoming.length) {
      // Saving the whole local snapshot would also discard remote-only changes.
      const files = [...conflicts, ...incoming].join(', ');
      return failure(`Remote changes in ${files}. Push to a new branch or review the remote changes before pushing.`);
    }
  }

  const hasChanges = Object.keys(changes.tokens).length || changes.themes.length || changes.metadata || changes.tokenSetChanges;
  // The token-level optimizer cannot represent a metadata-only change to a group.
  const groupsChanged = !isEqual(base.groups ?? {}, local.groups ?? {});
  const incremental = !groupsChanged && gitCapabilities[context.provider].incremental && multiFileEnabled && context.filePath
    && !context.filePath.endsWith('.json') && hasChanges;
  const saved = incremental && client.saveOptimized
    ? await client.saveOptimized(local, options, changes)
    : await client.save(local, options);
  if (saved === false) return failure('The Git provider did not save the token files. Check the branch and try again.');
  return { status: 'success', revision: await readRevision(client, context.provider) } as const;
}
