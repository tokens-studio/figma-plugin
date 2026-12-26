import { ErrorMessages } from '@/constants/ErrorMessages';
import { SystemFilenames } from '@/constants/SystemFilenames';
import type { ThemeObjectsList } from '@/types';
import type { AnyTokenSet } from '@/types/tokens';
import type { GitMultiFileObject, GitSingleFileObject } from '../GitTokenStorage';
import type { RemoteTokenStorageFile, RemoteTokenStorageMetadata } from '../RemoteTokenStorage';

export function sortedJsonPaths(entries: { path?: string }[]) {
  return entries.map(({ path }) => path)
    .filter((path): path is string => !!path?.endsWith('.json'))
    .sort((a, b) => a.localeCompare(b));
}

export function directoryFile(path: string, name: string, data: GitMultiFileObject): RemoteTokenStorageFile {
  if (name === SystemFilenames.THEMES) {
    return { type: 'themes', path, data: data as ThemeObjectsList };
  }
  if (name === SystemFilenames.METADATA) {
    return { type: 'metadata', path, data: data as RemoteTokenStorageMetadata };
  }
  return {
    type: 'tokenSet', path, name, data: data as AnyTokenSet<false>,
  };
}

// Providers expose different virtual paths for the records inside one JSON document.
export function splitGitFile(document: GitSingleFileObject, pathFor: (name: string) => string): RemoteTokenStorageFile[] {
  const files: RemoteTokenStorageFile[] = [
    { type: 'themes', path: pathFor(SystemFilenames.THEMES), data: document.$themes ?? [] },
  ];
  if (document.$metadata) {
    files.push({ type: 'metadata', path: pathFor(SystemFilenames.METADATA), data: document.$metadata });
  }
  Object.keys(document).forEach((name) => {
    if (!Object.values<string>(SystemFilenames).includes(name)) {
      files.push({
        type: 'tokenSet', path: pathFor(name), name, data: document[name],
      });
    }
  });
  return files;
}

export function parseGitFile(text: string, path: string) {
  let document: GitSingleFileObject;
  try {
    document = JSON.parse(text);
  } catch {
    return { errorMessage: ErrorMessages.VALIDATION_ERROR };
  }
  return splitGitFile(document, (name) => (name === SystemFilenames.METADATA ? path : `${path}/${name}.json`));
}
