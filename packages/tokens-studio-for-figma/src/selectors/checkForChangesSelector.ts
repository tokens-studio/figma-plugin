import { createSelector } from 'reselect';
import { tokenStateSelector } from './tokenStateSelector';

export const checkForChangesSelector = createSelector(
  tokenStateSelector,
  (state) => state.checkForChanges,
);
