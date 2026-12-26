import type { DocumentGroups } from '@/core/formats/document';
import { RemoteTokenStorageMetadata } from '@/storage/RemoteTokenStorage';
import { ThemeObjectsList } from './ThemeObjectsList';
import { AnyTokenList } from './tokens';

type RemoteResponseSuccess<Metadata = unknown> = {
  status: 'success',
  groups?: DocumentGroups;
  tokens: Record<string, AnyTokenList>
  themes: ThemeObjectsList
  metadata?: RemoteTokenStorageMetadata & Metadata | null
  commitSha?: string
  commitDate?: Date
};

type RemoteResponseFailure = {
  status: 'failure',
  errorMessage: string;
  errorType?: 'credential' | 'parsing' | 'connectivity' | 'other';
  errorHeader?: string;
  // Lets the start screen offer the right next step, e.g. signing in again.
  errorCode?: string;
};

export type RemoteResponseData<Metadata = unknown> = RemoteResponseSuccess<Metadata> | RemoteResponseFailure;

export type RemoteResponseStatus = {
  status: 'success' | 'failure';
  errorMessage?: string;
};
