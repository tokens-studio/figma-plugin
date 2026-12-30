import React, { useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { TokenGroupHeading } from './TokenGroupHeading';
import { StyledTokenGroup, StyledTokenGroupItems } from './StyledTokenGroup';
import { TokenButton } from '@/app/components/TokenButton';
import { displayTypeSelector, hideDeprecatedTokensSelector } from '@/selectors';
import { DeepKeyTokenMap, SingleToken, TokenTypeSchema } from '@/types/tokens';
import { isSingleToken } from '@/utils/is';
import { collapsedTokensSelector } from '@/selectors/collapsedTokensSelector';
import { ShowFormOptions, ShowNewFormOptions } from '@/types';
import { TokenTypes } from '@/constants/TokenTypes';
import { RootState } from '@/app/store';

type Props = {
  schema: TokenTypeSchema;
  tokenValues: DeepKeyTokenMap;
  path?: string | null;
  tokenKey: string;
  showNewForm: (opts: ShowNewFormOptions) => void;
  showForm: (opts: ShowFormOptions) => void;
};

const TokenGroup: React.FC<React.PropsWithChildren<React.PropsWithChildren<Props>>> = ({
  tokenValues, showNewForm, showForm, schema, path = null, tokenKey,
}) => {
  const parentPath = path || '';
  const isGroupCollapsed = useSelector((state: RootState) => {
    if (!parentPath) return false;
    const collapsed = collapsedTokensSelector(state);
    return collapsed.some(
      (parentKey) => (parentPath.startsWith(parentKey) && parentPath.charAt(parentKey.length) === '.')
        || parentPath === parentKey,
    );
  });
  const displayType = useSelector((state: RootState) => (
    schema.type === TokenTypes.COLOR ? displayTypeSelector(state) : 'GRID'
  ));
  const hideDeprecatedTokens = useSelector(hideDeprecatedTokensSelector);

  const tokenValuesEntries = React.useMemo(() => {
    if (isGroupCollapsed) return [];
    return Object.entries(tokenValues).map(([name, value]) => {
      const stringPath = [path, name].filter((n) => n).join('.');
      const isTokenGroup = !isSingleToken(value);

      return {
        stringPath,
        name,
        value,
        isTokenGroup,
        parent: parentPath,
      };
    });
  }, [tokenValues, path, parentPath, isGroupCollapsed]);

  const mappedItems = useMemo(() => {
    if (isGroupCollapsed) return [];
    return tokenValuesEntries
      .filter((item) => {
        // remove deprecated tokens if hideDeprecatedTokens is enabled
        const isDeprecated = hideDeprecatedTokens && isSingleToken(item.value) && item.value.$deprecated;

        return !isDeprecated;
      })
      .map((item) => ({
        item,
      }));
  }, [tokenValuesEntries, isGroupCollapsed, hideDeprecatedTokens]);

  const [draggedToken, setDraggedToken] = useState<SingleToken | null>(null);
  const [dragOverToken, setDragOverToken] = useState<SingleToken | null>(null);

  if (isGroupCollapsed || mappedItems.length === 0) {
    return null;
  }
  return (
    (
      <StyledTokenGroup displayType={displayType}>
        {mappedItems.map(({ item }) => (
          <React.Fragment key={item.stringPath}>
            {typeof item.value === 'object' && !isSingleToken(item.value) ? (
            // Need to add class to self-reference in css traversal
              (
                <StyledTokenGroupItems className="property-wrapper" data-testid={`token-group-${item.stringPath}`}>
                  <TokenGroupHeading showNewForm={showNewForm} label={item.name} path={item.stringPath} id="listing" type={schema.type || tokenKey} />
                  <TokenGroup
                    tokenValues={item.value}
                    showNewForm={showNewForm}
                    showForm={showForm}
                    schema={schema}
                    path={item.stringPath}
                    tokenKey={tokenKey}
                  />
                </StyledTokenGroupItems>
              )
            ) : (
              <TokenButton
                type={schema.type}
                token={item.value}
                showForm={showForm}
                draggedToken={draggedToken}
                dragOverToken={dragOverToken}
                setDraggedToken={setDraggedToken}
                setDragOverToken={setDragOverToken}
              />
            )}
          </React.Fragment>
        ))}
      </StyledTokenGroup>
    )
  );
};

export default React.memo(TokenGroup);
