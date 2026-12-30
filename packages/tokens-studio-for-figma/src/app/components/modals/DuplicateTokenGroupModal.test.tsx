import React from 'react';
import { Provider } from 'react-redux';
import userEvent from '@testing-library/user-event';
import { TokenTypes } from '@/constants/TokenTypes';
import { AnyTokenList } from '@/types/tokens';
import {
  createMockStore, fireEvent, render, waitFor,
} from '../../../../tests/config/setupTest';
import DuplicateTokenGroupModal from './DuplicateTokenGroupModal';

const mockDuplicateGroup = jest.fn();

jest.mock('@/app/store/useManageTokens', () => jest.fn(() => ({
  duplicateGroup: mockDuplicateGroup,
})));

const otherTokens: Record<string, AnyTokenList> = {
  global: [
    {
      value: '#f0',
      type: TokenTypes.COLOR,
      name: 'foo.bar.something.bar',
    },
  ],
  light: [],
  dark: [],
};

const tokens: Record<string, AnyTokenList> = {
  global: [
    {
      value: '#f0',
      type: TokenTypes.COLOR,
      name: 'foo.bar.something.bar',
    },
    {
      value: '#fff',
      type: TokenTypes.COLOR,
      name: 'otherfoo.something',
    },
  ],
};

const store = createMockStore({ tokenState: { tokens, activeTokenSet: 'global' } });

describe('DuplicateTokenGroupModal', () => {
  it('render without crashing', async () => {
    render(
      <Provider store={store}>
        <DuplicateTokenGroupModal
          isOpen
          type={TokenTypes.COLOR}
          newName="newName"
          oldName="oldName"
        />
      </Provider>,
    );
  });

  it('should disable duplication when there are duplicates', async () => {
    // A token with this name already exists. An existing group name alone is allowed.
    const newName = 'otherfoo.something';
    const oldName = 'otherfoo-copy';

    const { getByRole } = render(
      <Provider store={store}>
        <DuplicateTokenGroupModal
          isOpen
          type={TokenTypes.COLOR}
          newName={newName}
          oldName={oldName}
        />
      </Provider>,
    );

    await waitFor(async () => {
      expect(getByRole('button', { name: 'duplicate' })).toBeDisabled();
    });
  });

  it('should not disable duplication when there are no duplicates', async () => {
    const newName = 'foo.bar.ss';
    const oldName = 'otherfoo-copy';

    const { getByRole } = render(
      <Provider store={store}>
        <DuplicateTokenGroupModal
          isOpen
          type={TokenTypes.COLOR}
          newName={newName}
          oldName={oldName}
        />
      </Provider>,
    );

    await waitFor(async () => {
      expect(getByRole('button', { name: 'duplicate' })).not.toBeDisabled();
    });
  });

  it('should allow selecting multiple sets without closing the dropdown', async () => {
    const multiSetStore = createMockStore({ tokenState: { tokens: otherTokens, activeTokenSet: 'global' } });

    const { getByTestId } = render(
      <Provider store={multiSetStore}>
        <DuplicateTokenGroupModal
          isOpen
          type={TokenTypes.COLOR}
          newName="foo-copy"
          oldName="foo"
        />
      </Provider>,
    );

    await userEvent.click(getByTestId('duplicate-token-group-sets-trigger'), { pointerEventsCheck: 0 });
    await userEvent.click(getByTestId('duplicate-token-group-sets-checkbox-light'), { pointerEventsCheck: 0 });
    await userEvent.click(getByTestId('duplicate-token-group-sets-checkbox-dark'), { pointerEventsCheck: 0 });

    expect(getByTestId('duplicate-token-group-sets-content')).toBeInTheDocument();
    expect(getByTestId('duplicate-token-group-sets-checkbox-global')).toHaveAttribute('data-state', 'checked');
    expect(getByTestId('duplicate-token-group-sets-checkbox-light')).toHaveAttribute('data-state', 'checked');
    expect(getByTestId('duplicate-token-group-sets-checkbox-dark')).toHaveAttribute('data-state', 'checked');
  });

  it('should filter the sets through the search field', async () => {
    const multiSetStore = createMockStore({ tokenState: { tokens: otherTokens, activeTokenSet: 'global' } });

    const { getByTestId, queryByTestId } = render(
      <Provider store={multiSetStore}>
        <DuplicateTokenGroupModal
          isOpen
          type={TokenTypes.COLOR}
          newName="foo-copy"
          oldName="foo"
        />
      </Provider>,
    );

    await userEvent.click(getByTestId('duplicate-token-group-sets-trigger'), { pointerEventsCheck: 0 });
    await userEvent.type(getByTestId('duplicate-token-group-sets-search'), 'light');

    expect(getByTestId('duplicate-token-group-sets-item-light')).toBeInTheDocument();
    expect(queryByTestId('duplicate-token-group-sets-item-dark')).not.toBeInTheDocument();
  });

  it('should not validate or show errors when closed', () => {
    const { queryByRole } = render(
      <Provider store={store}>
        <DuplicateTokenGroupModal
          isOpen={false}
          type={TokenTypes.COLOR}
          newName="foo"
          oldName="foo"
        />
      </Provider>,
    );

    expect(queryByRole('button', { name: 'duplicate' })).not.toBeInTheDocument();
  });

  it('should show existing group error when newName matches oldName in active set', () => {
    const { getByRole, getByText } = render(
      <Provider store={store}>
        <DuplicateTokenGroupModal
          isOpen
          type={TokenTypes.COLOR}
          newName="foo"
          oldName="foo"
        />
      </Provider>,
    );

    expect(getByText('duplicateGroupModal.errors.existingGroup')).toBeInTheDocument();
    expect(getByRole('button', { name: 'duplicate' })).toBeDisabled();
  });

  it('should show noSetSelected error when all token sets are deselected', async () => {
    const multiSetStore = createMockStore({ tokenState: { tokens: otherTokens, activeTokenSet: 'global' } });

    const { getByTestId, getByRole, getByText } = render(
      <Provider store={multiSetStore}>
        <DuplicateTokenGroupModal
          isOpen
          type={TokenTypes.COLOR}
          newName="foo-copy"
          oldName="foo"
        />
      </Provider>,
    );

    await userEvent.click(getByTestId('duplicate-token-group-sets-trigger'), { pointerEventsCheck: 0 });
    await userEvent.click(getByTestId('duplicate-token-group-sets-checkbox-global'), { pointerEventsCheck: 0 });
    await userEvent.keyboard('{Escape}');

    expect(getByText('duplicateGroupModal.errors.noSetSelected')).toBeInTheDocument();
    expect(getByRole('button', { name: 'duplicate' })).toBeDisabled();
  });

  it('should show overlapping group error when duplicated tokens collide with an existing group', () => {
    const overlappingStore = createMockStore({
      tokenState: {
        activeTokenSet: 'global',
        tokens: {
          global: [
            { value: '#fff', type: TokenTypes.COLOR, name: 'groupA.primary' },
            { value: '#fff', type: TokenTypes.COLOR, name: 'groupB.primary' },
          ],
        },
      },
    });

    const { getByRole, getByText } = render(
      <Provider store={overlappingStore}>
        <DuplicateTokenGroupModal
          isOpen
          type={TokenTypes.COLOR}
          newName="groupB"
          oldName="groupA"
        />
      </Provider>,
    );

    expect(getByText('groupB.primary')).toBeInTheDocument();
    expect(getByRole('button', { name: 'duplicate' })).toBeDisabled();
  });

  it('should call duplicateGroup and onClose on submit', async () => {
    mockDuplicateGroup.mockClear();
    const onClose = jest.fn();

    const { getByRole } = render(
      <Provider store={store}>
        <DuplicateTokenGroupModal
          isOpen
          type={TokenTypes.COLOR}
          newName="foo.bar.ss"
          oldName="foo.bar"
          onClose={onClose}
        />
      </Provider>,
    );

    fireEvent.click(getByRole('button', { name: 'duplicate' }));

    await waitFor(() => {
      expect(mockDuplicateGroup).toHaveBeenCalledWith({
        oldName: 'foo.bar',
        newName: 'foo.bar.ss',
        tokenSets: ['global'],
        type: TokenTypes.COLOR,
      });
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  it('should submit cleanly when onClose is not provided', async () => {
    mockDuplicateGroup.mockClear();

    const { getByRole } = render(
      <Provider store={store}>
        <DuplicateTokenGroupModal
          isOpen
          type={TokenTypes.COLOR}
          newName="foo.bar.ss"
          oldName="foo.bar"
        />
      </Provider>,
    );

    fireEvent.click(getByRole('button', { name: 'duplicate' }));

    await waitFor(() => {
      expect(mockDuplicateGroup).toHaveBeenCalledWith({
        oldName: 'foo.bar',
        newName: 'foo.bar.ss',
        tokenSets: ['global'],
        type: TokenTypes.COLOR,
      });
    });
  });
});
