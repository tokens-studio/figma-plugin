import React from 'react';
import { Provider } from 'react-redux';
import userEvent from '@testing-library/user-event';
import { createMockStore, render, waitFor } from '../../../../tests/config/setupTest';
import ManageStylesAndVariables from './ManageStylesAndVariables';
import useTokens from '@/app/store/useTokens';
import { TokenSetStatus } from '@/constants/TokenSetStatus';
import { TokenTypes } from '@/constants/TokenTypes';

jest.mock('@/app/store/useTokens');
jest.mock('@/app/hooks/useCanUseThemes', () => ({ useCanUseThemes: () => true }));
jest.mock('./OptionsModal', () => () => null);
jest.mock('@/app/hooks/useConfirm', () => () => ({ confirm: async () => ({ data: ['color.brand'] }) }));

const VALUES = { context: null, perTheme: null, activeTheme: null };

// Returns the names of the steps the export ran, in order.
const exportWith = async ({ values = VALUES as typeof VALUES | null, deleted = true, variablesDone = true } = {}) => {
  const steps: string[] = [];
  const step = (name: string, outcome?: unknown) => jest.fn(async (...args: unknown[]) => {
    steps.push([name, ...args.filter((arg) => arg !== VALUES).flat()].join(' '));
    return outcome;
  });
  jest.mocked(useTokens).mockReturnValue({
    prepareThemeExport: step('prepare', values),
    removeVariablesForExport: step('delete', deleted),
    createVariablesFromThemes: step('variables', variablesDone),
    createStylesFromSelectedThemes: step('styles'),
  } as any);
  const store = createMockStore({
    tokenState: {
      // This token was a plain color in an earlier export, so its variable is offered for deletion.
      tokens: { global: [{ name: 'color.brand', type: TokenTypes.COLOR, value: 'linear-gradient(#000, #fff)' }] },
      themes: [{
        id: 'light', name: 'Light', selectedTokenSets: { global: TokenSetStatus.ENABLED }, $figmaVariableReferences: { 'color.brand': 'key' },
      }],
    },
  });
  const { getByText } = render(
    <Provider store={store}><ManageStylesAndVariables showModal setShowModal={jest.fn()} /></Provider>,
  );
  await userEvent.click(getByText('actions.export'));
  await waitFor(() => expect(steps.length).toBeGreaterThan(0));
  await new Promise((resolve) => { setTimeout(resolve, 0); });
  return steps;
};

describe('ManageStylesAndVariables', () => {
  it('loads the values first, then deletes, creates variables and creates styles', async () => {
    expect(await exportWith()).toEqual(['prepare light', 'delete color.brand', 'variables light', 'styles light']);
  });

  it('changes nothing in Figma when the values cannot be loaded', async () => {
    expect(await exportWith({ values: null })).toEqual(['prepare light']);
  });

  it('creates nothing when the deletion had to stop', async () => {
    expect(await exportWith({ deleted: false })).toEqual(['prepare light', 'delete color.brand']);
  });

  it('creates no styles when the variable export had to stop', async () => {
    expect(await exportWith({ variablesDone: false })).toEqual(['prepare light', 'delete color.brand', 'variables light']);
  });
});
