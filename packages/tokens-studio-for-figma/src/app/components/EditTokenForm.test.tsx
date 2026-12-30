import React from 'react';
import { Provider } from 'react-redux';
import {
  createMockStore, fireEvent, render, resetStore,
} from '../../../tests/config/setupTest';
import { EditTokenObject, TokenTypeSchema } from '@/types/tokens';
import { EditTokenFormStatus } from '@/constants/EditTokenFormStatus';
import { TokenTypes } from '@/constants/TokenTypes';
import tokenTypes from '@/config/tokenType.defs.json';
import EditTokenForm from './EditTokenForm';

const mockCreateSingleToken = jest.fn();
const mockDuplicateSingleToken = jest.fn();
jest.mock('../store/useManageTokens', () => jest.fn(() => ({
  createSingleToken: mockCreateSingleToken,
  duplicateSingleToken: mockDuplicateSingleToken,
})));

describe('EditTokenForm', () => {
  beforeEach(() => {
    resetStore();
    mockCreateSingleToken.mockClear();
    mockDuplicateSingleToken.mockClear();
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

  it('does not mutate the original typography token when clearing a field and canceling', () => {
    const originalValue = Object.freeze({
      fontFamily: 'Inter',
      fontSize: '16',
      letterSpacing: '2%',
    });
    const mockStore = createMockStore({
      uiState: {
        showEditForm: true,
        showAutoSuggest: true,
        editToken: {
          initialName: 'heading',
          name: 'heading',
          type: TokenTypes.TYPOGRAPHY,
          value: originalValue,
          status: EditTokenFormStatus.EDIT,
          schema: tokenTypes.typography as unknown as TokenTypeSchema,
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

    const letterSpacingInput = result.getByTestId('mention-input-letterSpacing');
    fireEvent.change(letterSpacingInput, { target: { value: '' } });
    fireEvent.click(result.getByText('cancel'));

    expect(originalValue).toEqual({
      fontFamily: 'Inter',
      fontSize: '16',
      letterSpacing: '2%',
    });
    result.unmount();
  });

  it('does not mutate the original typography token when duplicating and deleting a field', () => {
    const originalValue = Object.freeze({
      fontFamily: 'Inter',
      fontSize: '16',
      letterSpacing: '2%',
    });
    const mockStore = createMockStore({
      uiState: {
        showEditForm: true,
        showAutoSuggest: true,
        editToken: {
          initialName: 'heading-copy',
          name: 'heading-copy',
          type: TokenTypes.TYPOGRAPHY,
          value: originalValue,
          status: EditTokenFormStatus.DUPLICATE,
          schema: tokenTypes.typography as unknown as TokenTypeSchema,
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

    const letterSpacingInput = result.getByTestId('mention-input-letterSpacing');
    fireEvent.change(letterSpacingInput, { target: { value: '' } });
    fireEvent.click(result.getByText('duplicate'));

    expect(originalValue).toEqual({
      fontFamily: 'Inter',
      fontSize: '16',
      letterSpacing: '2%',
    });
    expect(mockDuplicateSingleToken).toHaveBeenCalledTimes(1);
    expect(mockDuplicateSingleToken).toHaveBeenCalledWith(expect.objectContaining({
      value: {
        fontFamily: 'Inter',
        fontSize: '16',
      },
    }));
    result.unmount();
  });

  it('does not mutate the original composition token when adding a property and canceling', () => {
    const originalValue = Object.freeze({
      fill: '{colors.primary}',
    });
    const mockStore = createMockStore({
      uiState: {
        showEditForm: true,
        showAutoSuggest: true,
        editToken: {
          initialName: 'card',
          name: 'card',
          type: TokenTypes.COMPOSITION,
          value: originalValue,
          status: EditTokenFormStatus.EDIT,
          schema: tokenTypes.composition as unknown as TokenTypeSchema,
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

    fireEvent.click(result.getByTestId('button-style-add-multiple'));
    fireEvent.click(result.getByText('cancel'));

    expect(originalValue).toEqual({
      fill: '{colors.primary}',
    });
    expect('' in originalValue).toBe(false);
    result.unmount();
  });
});
