import React from 'react';
import { Provider } from 'react-redux';
import userEvent from '@testing-library/user-event';
import { createMockStore, render, waitFor } from '../../../../tests/config/setupTest';
import ManageStylesAndVariables from './ManageStylesAndVariables';
import useTokens from '@/app/store/useTokens';
import { TokenSetStatus } from '@/constants/TokenSetStatus';

jest.mock('@/app/store/useTokens');
jest.mock('@/app/hooks/useCanUseThemes', () => ({ useCanUseThemes: () => true }));
jest.mock('./OptionsModal', () => () => null);

const exportWith = async (variablesDone: boolean) => {
  const createVariablesFromThemes = jest.fn().mockResolvedValue(variablesDone);
  const createStylesFromSelectedThemes = jest.fn().mockResolvedValue(undefined);
  jest.mocked(useTokens).mockReturnValue({ createVariablesFromThemes, createStylesFromSelectedThemes } as any);
  const store = createMockStore({
    tokenState: { themes: [{ id: 'light', name: 'Light', selectedTokenSets: { global: TokenSetStatus.ENABLED } }] },
  });
  const { getByText } = render(
    <Provider store={store}><ManageStylesAndVariables showModal setShowModal={jest.fn()} /></Provider>,
  );
  await userEvent.click(getByText('actions.export'));
  await waitFor(() => expect(createVariablesFromThemes).toHaveBeenCalledWith(['light']));
  await createVariablesFromThemes.mock.results[0].value;
  return createStylesFromSelectedThemes;
};

describe('ManageStylesAndVariables', () => {
  it('creates styles after the variables', async () => {
    expect(await exportWith(true)).toHaveBeenCalledWith(['light']);
  });

  it('creates no styles when the variable export had to stop', async () => {
    expect(await exportWith(false)).not.toHaveBeenCalled();
  });
});
