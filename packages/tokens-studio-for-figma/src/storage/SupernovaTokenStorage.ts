import { RemoteVersionIdentifier, Supernova, SupernovaError } from '@supernovaio/sdk';
import * as Sentry from '@sentry/react';
import { AnyTokenSet } from '@/types/tokens';
import { RemoteTokenStorage, RemoteTokenstorageErrorMessage, RemoteTokenStorageFile } from './RemoteTokenStorage';
import { ErrorMessages } from '../constants/ErrorMessages';
import { SystemFilenames } from '../constants/SystemFilenames';
import { SaveOption } from './FileTokenStorage';

export type SupernovaStorageSaveOptions = {
  commitMessage?: string;
};

export class SupernovaTokenStorage extends RemoteTokenStorage<SupernovaStorageSaveOptions, SaveOption> {
  private designSystemId: string;

  private mapping: string;

  private sdkInstance: Supernova;

  constructor(url: string, mapping: string, secret: string) {
    super();
    const parsedURL = new URL(url);
    const fragments = parsedURL.pathname.split('/');
    const isCloud = url.match(/\/\/(cloud|app).(dev\.|demo\.|staging\.|)supernova.io/)?.[1] === 'cloud';
    if (fragments.length < 5 || (isCloud && (fragments[1] !== 'ws' || fragments[3] !== 'ds'))) {
      throw new Error(
        'Design system URL is not properly formatted. Please copy URL from the cloud without modifying it and try again.',
      );
    }

    [this.designSystemId] = fragments[isCloud ? 4 : 2].split('-');
    this.mapping = mapping;
    this.sdkInstance = new Supernova(secret, { apiUrl: this.networkInstanceFromURL(url) });
  }

  public async read(): Promise<RemoteTokenStorageFile[] | RemoteTokenstorageErrorMessage> {
    try {
      const version = await this.getActiveVersion();
      const data: any = await this.sdkInstance.versions.getTokenStudioData(version);
      if (!data) return [];
      const { payload } = data;
      return [
        {
          type: 'themes',
          path: `${SystemFilenames.THEMES}.json`,
          data: payload.$themes ?? [],
        },
        ...(payload.$metadata
          ? [
            {
              type: 'metadata' as const,
              path: `${SystemFilenames.METADATA}.json`,
              data: payload.$metadata,
            },
          ]
          : []),
        ...(
          Object.entries(payload).filter(([key]) => !Object.values<string>(SystemFilenames).includes(key)) as [
            string,
            AnyTokenSet<false>,
          ][]
        ).map<RemoteTokenStorageFile>(([name, tokenSet]) => ({
          name,
          type: 'tokenSet',
          path: `${name}.json`,
          data: tokenSet,
        })),
      ];
    } catch (error) {
      // The active version may not have received a Tokens Studio push yet.
      if (error instanceof SupernovaError && error.status === 404) return [];
      return {
        errorMessage: ErrorMessages.SUPERNOVA_CREDENTIAL_ERROR,
      };
    }
  }

  public async write(files: Array<RemoteTokenStorageFile<any>>): Promise<boolean> {
    const version = await this.getActiveVersion();
    const dataObject = {
      $themes: [],
    } as any;
    files.forEach((file) => {
      if (file.type === 'themes') {
        dataObject.$themes = [...(dataObject.$themes ?? []), ...file.data];
      } else if (file.type === 'tokenSet') {
        dataObject[file.name] = file.data;
      } else if (file.type === 'metadata') {
        dataObject.$metadata = {
          ...(dataObject.$metadata ?? []),
          ...file.data,
        };
      }
    });

    const mapObject = JSON.parse(this.mapping);
    const object: any = {
      connection: {
        name: 'name',
      },
      settings: {
        dryRun: false,
        preciseCopy: true,
        verbose: false,
      },
      mapping: mapObject,
      payload: dataObject,
    };

    await this.sdkInstance.versions.writeTokenStudioData(version, object);
    return true;
  }

  private networkInstanceFromURL(url: string): string {
    if (url.includes('cloud.supernova.io') || url.includes('app.supernova.io')) {
      return 'https://api.supernova.io/api/v2';
    }
    if (url.includes('cloud.dev.supernova.io') || url.includes('app.dev.supernova.io')) {
      return 'https://api.dev.supernova.io/api/v2';
    }
    if (url.includes('cloud.demo.supernova.io') || url.includes('app.demo.supernova.io')) {
      return 'https://api.demo.supernova.io/api/v2';
    }
    if (url.includes('cloud.staging.supernova.io') || url.includes('app.staging.supernova.io')) {
      return 'https://api.staging.supernova.io/api/v2';
    }
    throw new Error('Unsupported Supernova URL');
  }

  private async getActiveVersion(): Promise<RemoteVersionIdentifier> {
    try {
      const version = await this.sdkInstance.versions.getActiveVersion(this.designSystemId);
      if (version) {
        return { designSystemId: this.designSystemId, versionId: version.id };
      }
    } catch (error) {
      Sentry.captureException(error);
    }
    throw new Error(ErrorMessages.SUPERNOVA_CREDENTIAL_ERROR);
  }
}
