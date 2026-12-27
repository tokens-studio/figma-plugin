import { capabilities, syncSnapshot } from './engine';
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
    name: 'GitHub', revision: 'sha', previousBranch: false,
  },
  [StorageProviderType.GITLAB]: {
    name: 'GitLab', revision: 'date', previousBranch: true,
  },
  [StorageProviderType.ADO]: {
    name: 'ADO', revision: null, previousBranch: true,
  },
  [StorageProviderType.BITBUCKET]: {
    name: 'Bitbucket', revision: null, previousBranch: false,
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
  // Sample before reading. A commit arriving during the read can trigger a
  // redundant comparison later, but can never be acknowledged sight unseen.
  const revision = await readRevision(client, provider);
  const content = await client.retrieve({ preserveFormat: true });
  if (!content || content.status === 'failure') return content;
  return {
    ...content,
    tokens: applyTokenSetOrder(content.tokens, content.metadata?.tokenSetOrder ?? Object.keys(content.tokens)),
    ...revision,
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
  const file = (data: Snapshot, name: string) => [
    data.tokens[name], data.groups?.[name],
    base.tokenFormat && data.tokens[name] ? data.formats?.[name] ?? data.tokenFormat : undefined,
  ];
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
  verifyBase?: boolean;
  conversion?: boolean;
  multiFileEnabled: boolean;
  changes: ChangedState;
  options: GitStorageSaveOption;
};

// Only skip the content read if the provider can prove the accepted revision is current.
// A missing revision, a failed poll or a provider without a revision API requires a fresh read.
async function needsComparison(client: Client, {
  context, branch, remoteChanged, verifyBase,
}: PushRequest) {
  if (branch && branch !== context.branch) return false;
  if (remoteChanged) return true;
  if (!verifyBase) return false;
  const revision = await readRevision(client, context.provider);
  if (context.provider === StorageProviderType.GITHUB && context.commitSha) {
    return context.commitSha !== revision.commitSha;
  }
  if (context.provider === StorageProviderType.GITLAB && context.commitDate && revision.commitDate) {
    return new Date(context.commitDate).getTime() !== new Date(revision.commitDate).getTime();
  }
  return true;
}

function extraChangedSets({
  base, local, changes, conversion,
}: PushRequest) {
  return Object.keys(local.tokens).filter((name) => {
    if (changes.tokens[name]?.length || changes.tokenSetChanges?.[name]) return false;
    const before = base.formats?.[name] ?? base.tokenFormat;
    const after = local.formats?.[name] ?? local.tokenFormat;
    return conversion || (before && after && before !== after)
      || !isEqual(base.groups?.[name], local.groups?.[name])
      || !isEqual(base.tokens[name], local.tokens[name]);
  });
}

export async function pushGit(client: Client, request: PushRequest) {
  const {
    context, branch, local, base, multiFileEnabled, changes, options,
  } = request;
  if (branch) client.selectBranch(branch);

  // The revision poll describes the current branch only. A push to a new branch
  // is also how the user can preserve local work before reconciling changes.
  const incremental = capabilities[context.provider].incrementalWrites && multiFileEnabled && context.filePath
    && !context.filePath.endsWith('.json');
  return syncSnapshot({
    async read() {
      if (!(await needsComparison(client, request))) {
        if (request.verifyBase && (!branch || branch === context.branch)
          && !request.conversion && !compareGitSnapshots(base, local, base).outgoing.length) return { action: 'keep' };
        return { action: 'write' };
      }
      const remote = await client.retrieve({ preserveFormat: true });
      if (!remote) return { action: 'stop', errorMessage: 'The remote token files are missing. Check the branch and path before pushing.' };
      if (remote.status === 'failure') return { action: 'stop', errorMessage: remote.errorMessage };
      const { conflicts, incoming, outgoing } = compareGitSnapshots(base, local, remote);
      if (conflicts.length || incoming.length) {
        const files = [...conflicts, ...incoming].join(', ');
        return { action: 'stop', errorMessage: `Remote changes in ${files}. Push to a new branch or review the remote changes before pushing.` };
      }
      return { action: outgoing.length || request.conversion ? 'write' : 'keep' };
    },
    async write() {
      const extraSets = incremental ? extraChangedSets(request) : [];
      const hasChanges = extraSets.length || Object.keys(changes.tokens).length || changes.themes.length || changes.metadata || changes.tokenSetChanges;
      return incremental && client.saveOptimized && hasChanges
        ? client.saveOptimized(local, options, extraSets.length ? { ...changes, extraSets } : changes)
        : client.save(local, options);
    },
    failure: 'The Git provider did not save the token files. Check the branch and try again.',
    confirm: () => readRevision(client, context.provider),
  });
}
