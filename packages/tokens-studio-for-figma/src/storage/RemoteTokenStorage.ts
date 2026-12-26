import { DeepTokensMap, ThemeObjectsList, ErrorCategory } from '@/types';
import { RemoteResponseData } from '@/types/RemoteResponseData';
import type { AnyTokenList, SingleToken } from '@/types/tokens';
import convertTokensToObject from '@/utils/convertTokensToObject';
import parseTokenValues from '@/utils/parseTokenValues';
import { SystemFilenames } from '@/constants/SystemFilenames';
import { categorizeError } from '@/utils/error/categorizeError';
import { StorageProviderType } from '@/constants/StorageProviderType';

export type RemoteTokenStorageMetadata = {
  tokenSetOrder?: string[];
  tokenSetsData?: Record<string, { isDynamic?: boolean }>;
  themeGroupsData?: Record<string, { id: string }>;
  changeSetId?: string;
};

export type RemoteTokenStorageData<Metadata> = {
  tokens: Record<string, AnyTokenList>;
  themes: ThemeObjectsList;
  metadata?: (RemoteTokenStorageMetadata & Metadata) | null;
};

export interface RemoteTokenStorageSingleTokenSetFile {
  type: 'tokenSet';
  path: string;
  name: string;
  data: Record<string, SingleToken<false> | DeepTokensMap<false>>; // @README we save tokens without their name, but rather key them by their name
}

export interface RemoteTokenStorageThemesFile {
  type: 'themes';
  path: string;
  data: ThemeObjectsList;
}

export interface RemoteTokenStorageMetadataFile<Metadata = unknown> {
  type: 'metadata';
  path: string;
  data: RemoteTokenStorageMetadata & Metadata;
}

export interface RemoteTokenstorageErrorMessage {
  errorMessage: string;
}

export interface RemoteTokenStorageCategorizedError {
  type: ErrorCategory;
  message: string;
}

export type RemoteTokenStorageFile<Metadata = unknown> =
  | RemoteTokenStorageSingleTokenSetFile
  | RemoteTokenStorageThemesFile
  | RemoteTokenStorageMetadataFile<Metadata>;

type RemoteStorageSaveOptions = {
  storeTokenIdInJsonEditor: boolean;
};

export function buildRemoteFiles<Metadata>(
  data: RemoteTokenStorageData<Metadata>,
  saveOptions: RemoteStorageSaveOptions,
): RemoteTokenStorageFile<Metadata>[] {
  const tokenSets = convertTokensToObject(data.tokens, saveOptions.storeTokenIdInJsonEditor);
  const files = Object.entries(tokenSets).map<RemoteTokenStorageFile<Metadata>>(([name, tokens]) => ({
    type: 'tokenSet', name, path: `${name}.json`, data: tokens,
  }));
  files.push({ type: 'themes', path: `${SystemFilenames.THEMES}.json`, data: data.themes });
  if (data.metadata) {
    files.push({ type: 'metadata', path: `${SystemFilenames.METADATA}.json`, data: data.metadata });
  }
  return files;
}

export abstract class RemoteTokenStorage<
  Metadata = unknown,
  SaveOptions extends RemoteStorageSaveOptions = { storeTokenIdInJsonEditor: boolean },
> {
  public abstract write(files: RemoteTokenStorageFile<Metadata>[], saveOptions?: SaveOptions): Promise<boolean>;
  public abstract read(): Promise<RemoteTokenStorageFile<Metadata>[] | RemoteTokenstorageErrorMessage>;

  protected handleError(error: any, provider?: StorageProviderType): RemoteTokenstorageErrorMessage {
    const { message } = categorizeError(error, {
      provider,
      operation: 'read',
      hasCredentials: true,
    });
    return { errorMessage: message };
  }

  protected createErrorResponse(error: any): RemoteResponseData<Metadata> {
    const { type, message, header } = categorizeError(error);
    return {
      status: 'failure',
      errorMessage: message,
      errorType: type,
      errorHeader: header,
    };
  }

  public async save(data: RemoteTokenStorageData<Metadata>, saveOptions: SaveOptions): Promise<boolean> {
    return this.write(buildRemoteFiles(data, saveOptions), saveOptions);
  }

  public async retrieve(): Promise<RemoteResponseData<Metadata> | null> {
    const data: RemoteTokenStorageData<Metadata> = {
      themes: [],
      tokens: {},
    };

    // start by reading the files from the remote source
    // it is up to the remote storage implementation to split it up into "File" objects
    const files = await this.read();
    // successfully fetch data
    if (Array.isArray(files)) {
      if (files.length === 0) {
        return null;
      }
      files.forEach((file) => {
        if (file.type === 'themes') {
          data.themes = [...data.themes, ...file.data];
        } else if (file.type === 'tokenSet') {
          data.tokens = {
            ...data.tokens,
            ...parseTokenValues({ [file.name]: file.data }, true),
          };
        } else if (file.type === 'metadata') {
          data.metadata = {
            ...data.metadata,
            ...file.data,
          };
        }
      });
      // Normalize metadata so the diff hook's baseState always has the same shape as
      // what useChangedState.buildMetadata produces. Repos without a $metadata.json
      // (fresh syncs, older repos predating the file) would otherwise leave metadata
      // undefined — isEqual(undefined, {tokenSetOrder}) is false, tripping a permanent
      // phantom diff that routes conversion pushes through saveOptimized with zero token
      // diffs and commits only $metadata.json (see PR #3941 for the corresponding
      // buildMetadata normalization). Derive tokenSetOrder directly from the retrieved
      // token-set files so the order matches the read()-side authoritative ordering,
      // independent of how data.tokens happened to be constructed above.
      if (!data.metadata) {
        const tokenSetOrder = files
          .filter((file): file is RemoteTokenStorageSingleTokenSetFile => file.type === 'tokenSet')
          .map((file) => file.name);
        data.metadata = { tokenSetOrder } as RemoteTokenStorageMetadata & Metadata;
      }
      return {
        status: 'success',
        ...data,
      };
    }
    return {
      status: 'failure',
      ...files,
    };
  }
}
