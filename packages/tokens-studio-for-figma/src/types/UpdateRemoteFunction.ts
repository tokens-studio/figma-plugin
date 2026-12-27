import type { DocumentSettings } from '@/core/formats/document';
import type { TokenFormatOptions } from '@/core/formats/keys';
import { Dispatch } from '@/app/store';
import type { StorageTypeCredentials } from './StorageType';
import { ThemeObjectsList } from './ThemeObjectsList';
import type { SingleToken } from './tokens';

export type UpdateRemoteFunctionPayload = DocumentSettings & {
  tokenFormat?: TokenFormatOptions;
  tokens: Record<string, SingleToken[]>
  themes: ThemeObjectsList
  context: Partial<StorageTypeCredentials>
  updatedAt?: string
  oldUpdatedAt?: string | null
  storeTokenIdInJsonEditor: boolean
  dispatch: Dispatch
};
export type UpdateRemoteFunction = (payload: UpdateRemoteFunctionPayload) => Promise<void>;
