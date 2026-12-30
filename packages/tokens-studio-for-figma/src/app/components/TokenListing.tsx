import React from 'react';
import extend from 'just-extend';
import { useDispatch, useSelector, useStore } from 'react-redux';
import { DeepKeyTokenMap, EditTokenObject, TokenTypeSchema } from '@/types/tokens';
import TokenGroup from './TokenGroup/TokenGroup';
import { Dispatch, RootState } from '../store';
import { TokenTypes } from '@/constants/TokenTypes';
import { collapsedSelector, collapsedTokenTypeObjSelector, showEmptyGroupsSelector } from '@/selectors';
import { EditTokenFormStatus } from '@/constants/EditTokenFormStatus';
import { ShowFormOptions, ShowNewFormOptions } from '@/types';
import Box from './Box';
import TokenListingHeading from './TokenListingHeading';
import { DEFAULT_GRADIENT_VALUE } from './GradientTokenForm';

type Props = {
  tokenKey: string;
  label: string;
  schema: TokenTypeSchema;
  values: DeepKeyTokenMap;
  isPro?: boolean;
};

const TokenListing: React.FC<React.PropsWithChildren<React.PropsWithChildren<Props>>> = ({
  tokenKey, label, schema, values, isPro,
}) => {
  const showEmptyGroups = useSelector(showEmptyGroupsSelector);
  const isCollapsed = useSelector(
    (state: RootState) => Boolean(collapsedTokenTypeObjSelector(state)[tokenKey as TokenTypes]),
  );
  const dispatch = useDispatch<Dispatch>();
  const store = useStore<RootState>();

  const showForm = React.useCallback(
    ({ token, name, status }: ShowFormOptions) => {
      dispatch.uiState.setShowEditForm(true);
      const type = token?.type || schema.type;
      let value = token?.value;
      if (!value) {
        if (type === TokenTypes.COLOR) value = '#';
        if (type === TokenTypes.GRADIENT) value = DEFAULT_GRADIENT_VALUE;
      }
      if (value && typeof value === 'object') {
        value = Array.isArray(value) ? extend(true, [], value) : extend(true, {}, value);
      }
      dispatch.uiState.setEditToken({
        ...token,
        type,
        schema,
        status,
        initialName: name,
        name,
        value,
      } as EditTokenObject);
    },
    [schema, dispatch],
  );

  const showNewForm = React.useCallback(
    ({ name = '' }: ShowNewFormOptions) => {
      showForm({ token: null, name, status: EditTokenFormStatus.CREATE });
    },
    [showForm],
  );

  const showDisplayToggle = React.useMemo(() => schema.type === TokenTypes.COLOR, [schema.type]);

  // TODO: Move this to state
  const handleSetIntCollapsed = React.useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      const state = store.getState();
      const collapsedTokenTypeObj = collapsedTokenTypeObjSelector(state);
      if (e.altKey) {
        const collapsed = collapsedSelector(state);
        dispatch.uiState.toggleCollapsed();
        const newCollapsedObj = Object.keys(collapsedTokenTypeObj).reduce<Record<string, boolean>>((acc, key) => {
          acc[key] = !collapsed;
          return acc;
        }, {});
        dispatch.tokenState.setCollapsedTokenTypeObj(newCollapsedObj);
      } else {
        dispatch.tokenState.setCollapsedTokenTypeObj({
          ...collapsedTokenTypeObj,
          [tokenKey]: !collapsedTokenTypeObj[tokenKey as TokenTypes],
        });
      }
    },
    [dispatch, store, tokenKey],
  );

  if (!values && !showEmptyGroups) return null;

  return (
    <Box css={{ borderBottom: '1px solid $borderMuted' }} data-testid={`tokenlisting-${tokenKey}`}>
      <TokenListingHeading
        onCollapse={handleSetIntCollapsed}
        showDisplayToggle={showDisplayToggle}
        tokenKey={tokenKey}
        label={label}
        isPro={isPro}
        showNewForm={showNewForm}
        isCollapsed={isCollapsed}
      />
      {values && (
        <Box
          data-testid={`tokenlisting-${tokenKey}-content`}
          css={{
            padding: '$4',
            display: isCollapsed ? 'none' : 'block',
            paddingTop: '$1',
          }}
        >
          {!isCollapsed && (
            <TokenGroup
              tokenValues={values}
              showNewForm={showNewForm}
              showForm={showForm}
              schema={schema}
              tokenKey={tokenKey}
            />
          )}
        </Box>
      )}
    </Box>
  );
};

// @README the memo props check used to be a deep equals
// but because the token sorting is done based on the order of an object
// it comes as back as equals since object key order is disregarded in lodash's
// isEqual check.
// @TODO we should probably not rely on object key order for sorting anyways
// since JS technically does not always ensure the same order of object keys.
// in practice this is always the case but it is something to keep in mind in theory
export default React.memo(TokenListing);
