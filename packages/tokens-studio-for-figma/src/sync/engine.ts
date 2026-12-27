import { StorageProviderType as Provider } from '@/constants/StorageProviderType';
import { compareUpdatedAt } from '@/utils/date';
import { isEqual } from '@/utils/isEqual';
import type { RemoteResponseData } from '@/types/RemoteResponseData';
import type { RemoteTokenStorageData } from '@/storage/RemoteTokenStorage';

type Capabilities = {
  branches: boolean;
  multiFile: boolean;
  incrementalWrites: boolean;
  revisionTracking: boolean;
  readOnly: boolean;
};

const snapshot = {
  branches: false, multiFile: false, incrementalWrites: false, revisionTracking: true, readOnly: false,
};
const git = { ...snapshot, branches: true, multiFile: true };

export const capabilities: Record<Provider, Capabilities> = {
  [Provider.GITHUB]: { ...git, incrementalWrites: true },
  [Provider.GITLAB]: git,
  [Provider.BITBUCKET]: { ...git, revisionTracking: false },
  [Provider.ADO]: { ...git, revisionTracking: false },
  [Provider.URL]: { ...snapshot, revisionTracking: false, readOnly: true },
  [Provider.JSONBIN]: snapshot,
  [Provider.GENERIC_VERSIONED_STORAGE]: snapshot,
  [Provider.SUPERNOVA]: { ...snapshot, revisionTracking: false },
  [Provider.LOCAL]: { ...snapshot, revisionTracking: false },
  [Provider.TOKENS_STUDIO_OAUTH]: {
    ...git, multiFile: false, incrementalWrites: true, revisionTracking: false,
  },
};

type Decision = { action: 'write' | 'keep' } | { action: 'stop'; errorMessage: string };

// The provider owns its reads, concurrency policy and confirmation. A comparison
// may authorize a write, accept an identical snapshot or require user review.
export async function syncSnapshot<T>(provider: {
  read: () => Promise<Decision>;
  write: () => Promise<boolean | void>;
  confirm: () => Promise<T>;
  failure: string;
}) {
  const decision = await provider.read();
  if (decision.action === 'stop') return { status: 'failure', errorMessage: decision.errorMessage } as const;
  if (decision.action === 'write' && await provider.write() === false) {
    return { status: 'failure', errorMessage: provider.failure } as const;
  }
  return { status: 'success', revision: await provider.confirm() } as const;
}

export async function compareVersion(
  previous: string | null,
  read: () => Promise<RemoteResponseData<{ updatedAt?: string }> | null>,
  local: RemoteTokenStorageData<unknown>,
  allowSame: boolean,
  newer: string,
): Promise<Decision> {
  if (!previous) return { action: 'write' };
  const remote = await read();
  if (remote?.status === 'failure') return { action: 'stop', errorMessage: remote.errorMessage };
  if (remote && isEqual(remote.tokens, local.tokens) && isEqual(remote.themes, local.themes)
    && isEqual(remote.metadata?.tokenSetOrder ?? Object.keys(remote.tokens), local.metadata?.tokenSetOrder)
    && isEqual(remote.groups, local.groups) && isEqual(remote.formats, local.formats)
    && remote.tokenFormat === local.tokenFormat) return { action: 'keep' };
  const comparison = await compareUpdatedAt(previous, remote?.metadata?.updatedAt ?? '');
  return comparison === 'remote_older' || (allowSame && comparison === 'same')
    ? { action: 'write' } : { action: 'stop', errorMessage: newer };
}
