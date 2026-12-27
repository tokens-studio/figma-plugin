import { buildRemoteFiles, RemoteTokenStorageFile, RemoteTokenStorageData } from './RemoteTokenStorage';
import { GitStorageSaveOptions, GitStorageSaveOption } from './GitTokenStorage';
import { SystemFilenames } from '@/constants/SystemFilenames';

export type OptimizedSyncResult = {
  filteredFiles: RemoteTokenStorageFile<GitStorageSaveOptions>[];
  filesToDelete: string[];
  hasChanges: boolean;
};

export type ChangedState = {
  tokens: Record<string, any[]>;
  extraSets?: string[];
  themes: any[];
  metadata: any;
  // Set-level additions/removals (see findDifferentState). Empty sets produce
  // no token-level changes, so without this they would never be written or deleted.
  tokenSetChanges?: Record<string, 'NEW' | 'REMOVE'>;
};

/**
 * Shared Git sync optimization utility that filters files based on changed state
 * and detects files that need to be deleted. Can be used by any Git-based storage provider.
 */
export class GitSyncOptimizer {
  /**
   * Analyzes the changed state and returns optimized file operations
   * @param data Current token data to save
   * @param saveOptions Save options including commit message
   * @param changedState Object containing information about what has changed
   * @returns Optimized sync result with filtered files and deletions
   */
  public static optimizeSync(
    data: RemoteTokenStorageData<GitStorageSaveOptions>,
    saveOptions: GitStorageSaveOption,
    changedState: ChangedState,
  ): OptimizedSyncResult {
    // Select before serialization. A single edit must not rebuild every file.
    const extra = new Set(changedState.extraSets);
    const tokens = Object.fromEntries(Object.entries(data.tokens).filter(([name]) => (
      extra.has(name) || changedState.tokens[name]?.length > 0 || changedState.tokenSetChanges?.[name] === 'NEW'
    )));
    const filteredFiles = buildRemoteFiles({ ...data, tokens }, saveOptions).filter((file) => {
      if (file.type === 'themes') return changedState.themes.length > 0;
      if (file.type === 'metadata') return Boolean(changedState.metadata);
      return true;
    });

    // Empty sets have no token changes. Non-empty removals can appear in both lists.
    const removed = new Set<string>();
    Object.entries(changedState.tokens).forEach(([name, changes]) => {
      if (changes.some((change) => change.importType === 'REMOVE')) removed.add(name);
    });
    Object.entries(changedState.tokenSetChanges ?? {}).forEach(([name, change]) => {
      if (change === 'REMOVE') removed.add(name);
    });
    const filesToDelete = Array.from(removed)
      .filter((name) => !(name in data.tokens))
      .map((name) => `${name}.json`);

    return {
      filteredFiles,
      filesToDelete,
      hasChanges: filteredFiles.length > 0 || filesToDelete.length > 0,
    };
  }

  /**
   * Creates a changeset for multi-file Git operations
   * @param files Files to include in the changeset
   * @param basePath Base path for the repository
   * @returns Record of file paths to file contents
   */
  public static createMultiFileChangeset(
    files: RemoteTokenStorageFile<GitStorageSaveOptions>[],
    basePath: string,
  ): Record<string, string> {
    const filesChangeset: Record<string, string> = {};

    files.forEach((file) => {
      if (file.type === 'tokenSet') {
        filesChangeset[`${basePath}/${file.name}.json`] = JSON.stringify(file.data, null, 2);
      } else if (file.type === 'themes') {
        filesChangeset[`${basePath}/${SystemFilenames.THEMES}.json`] = JSON.stringify(file.data, null, 2);
      } else if (file.type === 'metadata') {
        filesChangeset[`${basePath}/${SystemFilenames.METADATA}.json`] = JSON.stringify(file.data, null, 2);
      }
    });

    return filesChangeset;
  }

  /**
   * Prepares file deletion paths with the base path prefix
   * @param filesToDelete Array of file names to delete
   * @param basePath Base path for the repository
   * @returns Array of full file paths to delete
   */
  public static prepareFileDeletions(filesToDelete: string[], basePath: string): string[] {
    return filesToDelete.map((fileName) => `${basePath}/${fileName}`);
  }
}
