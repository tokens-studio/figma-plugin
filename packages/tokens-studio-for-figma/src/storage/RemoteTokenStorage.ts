import type { DocumentSettings } from '@/core/formats/document';
import { DeepTokensMap, ThemeObjectsList, ErrorCategory } from '@/types';
import { RemoteResponseData } from '@/types/RemoteResponseData';
import type { AnyTokenList, SingleToken } from '@/types/tokens';
import convertTokensToObject from '@/utils/convertTokensToObject';
import { setFormat } from '@/plugin/TokenFormatStoreClass';
import { SystemFilenames } from '@/constants/SystemFilenames';
import { categorizeError } from '@/utils/error/categorizeError';
import { readDocument, sourceSettings } from '@/core/formats/document';
import { TokenFormatOptions } from '@/core/formats/keys';
import { StorageProviderType } from '@/constants/StorageProviderType';

export type RemoteTokenStorageMetadata = {
  tokenSetOrder?: string[];
  tokenSetsData?: Record<string, { isDynamic?: boolean }>;
  themeGroupsData?: Record<string, { id: string }>;
  changeSetId?: string;
};

export type RemoteTokenStorageData<Metadata> = {
  tokenFormat?: TokenFormatOptions;
  groups?: DocumentSettings['groups'];
  formats?: DocumentSettings['formats'];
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
  format?: TokenFormatOptions;
};

export function buildRemoteFiles<Metadata>(
  data: RemoteTokenStorageData<Metadata>,
  saveOptions: RemoteStorageSaveOptions,
): RemoteTokenStorageFile<Metadata>[] {
  const tokenSets = convertTokensToObject(data.tokens, saveOptions.storeTokenIdInJsonEditor, saveOptions.format ?? data.tokenFormat, data.groups, data.formats);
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

  public async retrieve({ preserveFormat = false } = {}): Promise<RemoteResponseData<Metadata> | null> {
    const files = await this.read();
    if (!Array.isArray(files)) return { status: 'failure', ...files };
    if (!files.length) return null;

    const tokenFiles = files.filter((file): file is RemoteTokenStorageSingleTokenSetFile => file.type === 'tokenSet');
    const document = readDocument(Object.fromEntries(tokenFiles.map((file) => [file.name, file.data])), true);
    const data: RemoteTokenStorageData<Metadata> = {
      themes: [],
      tokens: document.sets,
      ...(document.groups && { groups: document.groups }),
    };
    files.forEach((file) => {
      if (file.type === 'themes') {
        data.themes.push(...file.data);
      } else if (file.type === 'metadata') {
        data.metadata = {
          ...data.metadata,
          ...file.data,
        };
      }
    });
    // Match the diff hook's base for repos without $metadata.json. Keep file
    // order even for numeric set names, which Object.keys would sort.
    if (!data.metadata) {
      const tokenSetOrder = tokenFiles.map((file) => file.name);
      data.metadata = { tokenSetOrder } as RemoteTokenStorageMetadata & Metadata;
    }
    const settings = sourceSettings(document);
    if (!preserveFormat && settings.tokenFormat) setFormat(settings.tokenFormat);
    return {
      status: 'success',
      ...data,
      ...(preserveFormat && settings),
    };
  }
}
