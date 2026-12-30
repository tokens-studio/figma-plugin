import React from 'react';
import { TokenTypes } from '@/constants/TokenTypes';
import { DeepKeyTokenMap, TokenTypeSchema } from '@/types/tokens';
import {
  fireEvent, render,
} from '../../../tests/config/setupTest';
import TokenListing from './TokenListing';
import { store } from '../store';
import tokenTypes from '@/config/tokenType.defs.json';
import { EditTokenFormStatus } from '@/constants/EditTokenFormStatus';

const key = 'sizing';
const schema = {
  label: 'Sizing',
  property: 'Size',
  type: TokenTypes.SIZING,
  schemas: {
    value: {
      type: 'string',
    },
  },
};
const values = {
  1: {
    name: 'small',
    type: TokenTypes.SIZING,
    value: '1',
  },
  2: {
    name: 'big',
    type: TokenTypes.SIZING,
    value: '2',
  },
};

describe('TokenListing', () => {
  it('should display token list', () => {
    const { getByText } = render(<TokenListing
      tokenKey={key}
      label={key}
      schema={schema as TokenTypeSchema}
      values={values as DeepKeyTokenMap}
    />);
    expect(getByText('sizing')).toBeInTheDocument();
    expect(getByText('small')).toBeInTheDocument();
  });

  it('should collapse token list', async () => {
    const { getByTestId } = render(<TokenListing
      tokenKey={key}
      label={key}
      schema={schema as TokenTypeSchema}
      values={values as DeepKeyTokenMap}
    />);
    await fireEvent.click(getByTestId('tokenlisting-sizing-collapse-button'));
    const { collapsedTokenTypeObj } = store.getState().tokenState;
    expect(collapsedTokenTypeObj.sizing).toBe(true);
  });

  it('should collapse all token list', async () => {
    const { getByTestId } = render(<TokenListing
      tokenKey={key}
      label={key}
      schema={schema as TokenTypeSchema}
      values={values as DeepKeyTokenMap}
    />);
    await fireEvent.click(getByTestId('tokenlisting-sizing-collapse-button'), {
      bubbles: true,
      cancelable: true,
      altKey: true,
    });
    const { collapsedTokenTypeObj } = store.getState().tokenState;
    expect(collapsedTokenTypeObj).toEqual(Object.keys(tokenTypes).reduce<Partial<Record<TokenTypes, boolean>>>((acc, tokenType) => {
      acc[tokenType as TokenTypes] = true;
      return acc;
    }, {}));
  });

  it('should show new form', async () => {
    const { getByTestId } = render(
      <TokenListing
        tokenKey={key}
        label={key}
        schema={schema as TokenTypeSchema}
        values={values as DeepKeyTokenMap}
      />,
    );
    await fireEvent.click(getByTestId('button-add-new-token'));
    expect(store.getState().uiState.editToken).toEqual({
      initialName: '',
      name: '',
      schema,
      type: TokenTypes.SIZING,
      status: EditTokenFormStatus.CREATE,
    });
  });

  it('unmounts token group content when collapsed while preserving the hidden content container', async () => {
    store.dispatch.tokenState.setCollapsedTokenTypeObj({ sizing: false });
    const { getByTestId, queryByText } = render(
      <TokenListing
        tokenKey={key}
        label={key}
        schema={schema as TokenTypeSchema}
        values={values as DeepKeyTokenMap}
      />,
    );

    expect(queryByText('small')).toBeInTheDocument();

    await fireEvent.click(getByTestId('tokenlisting-sizing-collapse-button'));
    expect(getByTestId('tokenlisting-sizing-content')).toBeInTheDocument();
    expect(queryByText('small')).not.toBeInTheDocument();

    await fireEvent.click(getByTestId('tokenlisting-sizing-collapse-button'));
    expect(queryByText('small')).toBeInTheDocument();
  });

  it('deep-clones object and array token values when opening the edit form', async () => {
    store.dispatch.tokenState.setCollapsedTokenTypeObj({ typography: false, boxShadow: false });
    const typographyValue = { fontFamily: 'Inter', letterSpacing: '2%' };
    const typographyValues = {
      heading: {
        name: 'heading',
        type: TokenTypes.TYPOGRAPHY,
        value: typographyValue,
      },
    };
    const { getByText } = render(
      <TokenListing
        tokenKey="typography"
        label="typography"
        schema={tokenTypes.typography as unknown as TokenTypeSchema}
        values={typographyValues as unknown as DeepKeyTokenMap}
      />,
    );

    await fireEvent.click(getByText('heading'), { metaKey: true, ctrlKey: true });
    const editedTypography = store.getState().uiState.editToken;
    expect(editedTypography?.value).toEqual(typographyValue);
    expect(editedTypography?.value).not.toBe(typographyValue);

    const shadowValue = [{
      x: '0', y: '2', blur: '4', spread: '0', color: '#000000', type: 'dropShadow',
    }];
    const shadowValues = {
      elevation: {
        name: 'elevation',
        type: TokenTypes.BOX_SHADOW,
        value: shadowValue,
      },
    };
    const { getByText: getShadowText } = render(
      <TokenListing
        tokenKey="boxShadow"
        label="boxShadow"
        schema={tokenTypes.boxShadow as unknown as TokenTypeSchema}
        values={shadowValues as unknown as DeepKeyTokenMap}
      />,
    );

    await fireEvent.click(getShadowText('elevation'), { metaKey: true, ctrlKey: true });
    const editedShadow = store.getState().uiState.editToken;
    expect(editedShadow?.value).toEqual(shadowValue);
    expect(editedShadow?.value).not.toBe(shadowValue);
    expect((editedShadow?.value as unknown[])[0]).not.toBe(shadowValue[0]);
  });
});
