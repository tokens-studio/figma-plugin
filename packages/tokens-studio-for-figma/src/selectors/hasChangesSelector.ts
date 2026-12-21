import { createSelector } from 'reselect';
import { compareLastSyncedState } from '@/utils/compareLastSyncedState';
import { tokensSelector } from './tokensSelector';
import { themesListSelector } from './themesListSelector';
import { lastSyncedStateSelector } from './lastSyncedStateSelector';
import { tokenFormatSelector } from './tokenFormatSelector';

export const hasChangesSelector = createSelector(
  tokensSelector,
  themesListSelector,
  lastSyncedStateSelector,
  tokenFormatSelector,
  (tokens, themes, lastSyncedState, tokenFormat) => (
    !compareLastSyncedState(tokens, themes, lastSyncedState, tokenFormat)
  ),
);
