// The SDK imports Zod 4 declarations that TypeScript 4.7 cannot parse.
// Remove this type-only mapping when the plugin moves to TypeScript 5.5+.
// Keep the class and method signatures aligned with the upstream declarations.
/* eslint-disable max-classes-per-file, @typescript-eslint/ban-types */

export interface RemoteVersionIdentifier {
  designSystemId: string;
  versionId: string;
}

export declare class SupernovaError extends Error {
  status: number | null;
}

export declare class Supernova {
  constructor(apiKey: string, options: { apiUrl: string });

  versions: {
    getActiveVersion(designSystemId: string): Promise<{ id: string } | null>;
    getTokenStudioData(version: RemoteVersionIdentifier): Promise<object>;
    writeTokenStudioData(version: RemoteVersionIdentifier, data: object): Promise<object>;
  };
}
