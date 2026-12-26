import { StorageProviderType } from '@/constants/StorageProviderType';
import { ADOTokenStorage } from '@/storage/ADOTokenStorage';
import { BitbucketTokenStorage } from '@/storage/BitbucketTokenStorage';
import { GithubTokenStorage } from '@/storage/GithubTokenStorage';
import { GitlabTokenStorage } from '@/storage/GitlabTokenStorage';
import { GitTokenStorage } from '@/storage/GitTokenStorage';
import { StorageTypeCredentials } from '@/types/StorageType';
import { getRepositoryInformation } from './getRepositoryInformation';

export type GitCredentials = Extract<StorageTypeCredentials, { filePath: string }>;
export type GitlabCredentials = Extract<GitCredentials, { provider: StorageProviderType.GITLAB }>;

export const gitNames = {
  [StorageProviderType.GITHUB]: 'GitHub',
  [StorageProviderType.GITLAB]: 'GitLab',
  [StorageProviderType.ADO]: 'ADO',
  [StorageProviderType.BITBUCKET]: 'Bitbucket',
};

function configure<T extends GitTokenStorage>(client: T, context: GitCredentials, isProUser: boolean) {
  if (context.filePath) client.changePath(context.filePath);
  if (context.branch) client.selectBranch(context.branch);
  if (isProUser) client.enableMultiFile();
  return client;
}

export function createGitLabClient(context: GitlabCredentials, isProUser: boolean) {
  const {
    secret, id, baseUrl, branch, previousSourceBranch,
  } = context;
  const { repositoryId } = getRepositoryInformation(id);
  const client = new GitlabTokenStorage(secret, repositoryId, id, baseUrl ?? '', branch, previousSourceBranch);
  return configure(client, context, isProUser).assignProjectId();
}

export async function createGitClient(context: GitCredentials, isProUser: boolean) {
  const { secret, baseUrl } = context;
  switch (context.provider) {
    case StorageProviderType.GITLAB:
      return createGitLabClient(context, isProUser);
    case StorageProviderType.ADO:
      return configure(new ADOTokenStorage(context), context, isProUser);
    case StorageProviderType.GITHUB: {
      const [owner, repo] = context.id.split('/');
      return configure(new GithubTokenStorage(secret, owner, repo, baseUrl ?? ''), context, isProUser);
    }
    case StorageProviderType.BITBUCKET: {
      const [owner, repo] = context.id.split('/');
      const client = new BitbucketTokenStorage(secret, owner, repo, baseUrl ?? '', context.username, context.apiToken);
      return configure(client, context, isProUser);
    }
    default:
      throw new Error('Unsupported Git provider');
  }
}

export type GitClient = Awaited<ReturnType<typeof createGitClient>>;

export async function readRevision(client: GitClient): Promise<{ commitSha?: string; commitDate?: Date }> {
  if ('getCommitSha' in client) {
    const commitSha = await client.getCommitSha();
    if (commitSha) return { commitSha };
  }
  if ('getLatestCommitDate' in client) {
    const commitDate = await client.getLatestCommitDate();
    if (commitDate) return { commitDate };
  }
  return {};
}
