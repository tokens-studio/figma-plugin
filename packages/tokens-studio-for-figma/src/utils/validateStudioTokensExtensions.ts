import { SingleToken } from '@/types/tokens';

type StudioTokensExtension = NonNullable<SingleToken['$extensions']>['studio.tokens'];

export default function validateStudioTokensExtensions(payload: SingleToken): StudioTokensExtension {
  const studioTokens = payload?.$extensions?.['studio.tokens'];
  // Imported or synced data can contain null or a primitive here
  if (studioTokens && typeof studioTokens === 'object') {
    const studioTokensExtension = Object.keys(studioTokens).reduce((accExt, k) => {
      const extension = studioTokens[k];
      if (extension && Object.values(extension).length > 0) {
        accExt[k] = extension;
      }

      return accExt;
    }, {});
    if (Object.keys(studioTokensExtension).length > 0) {
      return studioTokensExtension;
    }
  }

  return undefined;
}
