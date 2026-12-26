import { TokenSetStatus } from '@/constants/TokenSetStatus';
import { TokenTypes } from '@/constants/TokenTypes';
import { RemoteTokenStorageSingleTokenSetFile, RemoteTokenStorageThemesFile } from '../RemoteTokenStorage';

export function redTokenSet() {
  return { red: { type: TokenTypes.COLOR as const, name: 'red', value: '#ff0000' } };
}

export function nestedTokenSet() {
  return { colors: { red: { type: TokenTypes.COLOR as const, value: '#ff0000' } } };
}

export function lightThemes() {
  return [{ id: 'light', name: 'Light', selectedTokenSets: { global: TokenSetStatus.ENABLED } }];
}

export function emptyThemes(mode: 'light' | 'dark') {
  return [{ id: mode, name: mode === 'light' ? 'Light' : 'Dark', selectedTokenSets: {} }];
}

export function themesFile(themes: RemoteTokenStorageThemesFile['data'] = lightThemes()): RemoteTokenStorageThemesFile {
  return { type: 'themes', path: '$themes.json', data: themes };
}

export function globalFile(data: RemoteTokenStorageSingleTokenSetFile['data'] = redTokenSet()): RemoteTokenStorageSingleTokenSetFile {
  return {
    type: 'tokenSet', name: 'global', path: 'global.json', data,
  };
}
