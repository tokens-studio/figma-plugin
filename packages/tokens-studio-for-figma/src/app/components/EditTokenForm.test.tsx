import React from 'react';
import { Provider } from 'react-redux';
import {
  createMockStore, fireEvent, render, resetStore,
} from '../../../tests/config/setupTest';
import { EditTokenObject, TokenTypeSchema } from '@/types/tokens';
import { EditTokenFormStatus } from '@/constants/EditTokenFormStatus';
import { TokenTypes } from '@/constants/TokenTypes';
import EditTokenForm from './EditTokenForm';

const mockCreateSingleToken = jest.fn();
jest.mock('../store/useManageTokens', () => jest.fn(() => ({
  createSingleToken: mockCreateSingleToken,
})));

describe('EditTokenForm', () => {
  beforeEach(() => {
    resetStore();
  });
  it('should render editTokenForm', () => {
    const mockStore = createMockStore({
      uiState: {
        showEditForm: true,
        showAutoSuggest: true,
        editToken: {
          initialName: '',
          name: '',
          status: EditTokenFormStatus.CREATE,
          schema: {
            type: TokenTypes.SIZING,
            value: {
              type: 'string',
            },
          } as unknown as TokenTypeSchema,
        } as EditTokenObject,
      },
    });

    const result = render(
      <Provider store={mockStore}>
        <EditTokenForm resolvedTokens={[]} />
      </Provider>,
    );

    expect(result.getByText('create')).toBeInTheDocument();
    result.unmount();
  });

  it('warns about an existing token path while editing a dimension', () => {
    const mockStore = createMockStore({
      uiState: {
        showEditForm: true,
        editToken: {
          name: 'size',
          type: TokenTypes.DIMENSION,
          value: '12',
          status: EditTokenFormStatus.CREATE,
          schema: { type: TokenTypes.DIMENSION, value: { type: 'string' } },
        } as unknown as EditTokenObject,
      },
      tokenState: { activeTokenSet: 'global' },
    });
    const form = render(
      <Provider store={mockStore}>
        <EditTokenForm resolvedTokens={[{
          name: 'size', value: '2px', internal__Parent: 'global', type: TokenTypes.DIMENSION,
        }]}
        />
      </Provider>,
    );
    const name = form.getByTestId('input-name');
    fireEvent.change(name, { target: { value: 'size.child' } });
    expect(form.getByText('create').closest('button')).toBeDisabled();
    fireEvent.change(name, { target: { value: 'size..invalid' } });
    expect(form.getByText('create').closest('button')).toBeDisabled();
  });

  it('should create a new token', () => {
    const mockStore = createMockStore({
      uiState: {
        showEditForm: true,
        showAutoSuggest: true,
        editToken: {
          initialName: '',
          name: '',
          status: EditTokenFormStatus.CREATE,
          schema: {
            type: TokenTypes.SIZING,
            value: {
              type: 'string',
            },
          } as unknown as TokenTypeSchema,
        } as EditTokenObject,
      },
      tokenState: {
        tokens: {
          global: [],
        },
      },
    });

    const result = render(
      <Provider store={mockStore}>
        <EditTokenForm resolvedTokens={[]} />
      </Provider>,
    );

    const nameInputElement = result.getByTestId('input-name');
    const valueInputElement = result.getByTestId('mention-input-value');
    fireEvent.change(nameInputElement, { target: { value: 'size-token' } });
    fireEvent.change(valueInputElement, { target: { value: '12' } });
    const createButton = result.getByText('create');
    createButton.click();
    expect(mockCreateSingleToken).toBeCalledTimes(1);
  });
});
