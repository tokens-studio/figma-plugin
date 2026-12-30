import React, { useContext, useMemo } from 'react';
import { useSelector } from 'react-redux';
import { TokensContext, getResolvedToken } from '@/context';
import { TokenTypes } from '@/constants/TokenTypes';
import { SingleToken } from '@/types/tokens';
import { TokenTooltip } from '../TokenTooltip';
import BrokenReferenceIndicator from '../BrokenReferenceIndicator';
import { displayTypeSelector } from '@/selectors';
import { RootState } from '@/app/store';
import { StyledTokenButton, StyledTokenButtonText } from './StyledTokenButton';
import { gradientTokenToCss, isGradientTokenValue } from '@/utils/color';
import { TokenGradientValue } from '@/types/values';
import { getAliasValue } from '@/utils/alias';

type Props = {
  active: boolean;
  type: TokenTypes;
  token: SingleToken;
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
};

export default function TokenButtonContent({
  token, active, type, onClick,
}: Props) {
  const tokensContext = useContext(TokensContext);
  const displayType = useSelector((state: RootState) => (
    type === TokenTypes.COLOR || type === TokenTypes.GRADIENT ? displayTypeSelector(state) : 'GRID'
  ));

  // Avoid useTokens() here: it subscribes to many store slices, and this renders once per token
  const displayValue = useMemo(() => (
    getResolvedToken(tokensContext, token.name)?.value
  ), [token.name, tokensContext]);

  const showValue = React.useMemo(() => {
    let show = true;
    if (type === TokenTypes.COLOR || type === TokenTypes.GRADIENT) {
      show = false;
      if (displayType === 'LIST') {
        show = true;
      }
    }
    return show;
  }, [type, displayType]);

  // Only show the last part of a token in a group
  const visibleName = React.useMemo(() => {
    const visibleDepth = 1;
    return (token.name ?? '').split('.').slice(-visibleDepth).join('.');
  }, [token.name]);

  const handleButtonClick = React.useCallback((event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    onClick(event);
  }, [onClick]);

  // Use inline style instead of Stitches css={} for dynamic per-token values so Stitches does not
  // hash and inject a unique CSSOM rule per token color/gradient/radius into <style>.
  const styleOverrides = React.useMemo<React.CSSProperties | undefined>(() => {
    switch (type) {
      case TokenTypes.COLOR: {
        return {
          '--backgroundColor': String(displayValue),
        } as React.CSSProperties;
      }
      case TokenTypes.GRADIENT: {
        let gradVal: TokenGradientValue | null = null;
        if (isGradientTokenValue(displayValue)) {
          gradVal = displayValue;
        } else if (isGradientTokenValue(token.value)) {
          gradVal = token.value;
        }
        let bg = 'transparent';
        if (gradVal) {
          // Resolve any stop colors that are token references (e.g. {color.brand}) so
          // the swatch renders correctly when displayValue was corrupted by server merge.
          const tokenLookup = tokensContext.resolvedTokensMap ?? (tokensContext.resolvedTokens as SingleToken[]);
          const resolvedStops = gradVal.stops.map((stop) => {
            if (typeof stop.color === 'string' && stop.color.startsWith('{')) {
              const resolved = getAliasValue(stop.color, tokenLookup);
              return { ...stop, color: typeof resolved === 'string' ? resolved : stop.color };
            }
            return stop;
          });
          bg = gradientTokenToCss({ ...gradVal, stops: resolvedStops });
        } else if (typeof displayValue === 'string') {
          bg = displayValue;
        }
        return {
          '--backgroundColor': bg,
        } as React.CSSProperties;
      }
      case TokenTypes.BORDER_RADIUS: {
        if (typeof displayValue === 'string' || typeof displayValue === 'number') {
          const trimmed = String(displayValue).trim();
          if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
            return {
              borderRadius: `${trimmed}px`,
            };
          }
        }
        return undefined;
      }
      default: {
        return undefined;
      }
    }
  }, [type, displayValue, token.value, tokensContext]);

  return (
    <TokenTooltip token={token}>
      <StyledTokenButton
        tokenType={type as TokenTypes.COLOR}
        displayType={displayType}
        active={active}
        deprecated={!!token.$deprecated}
        type="button"
        onClick={handleButtonClick}
        style={styleOverrides}
      >
        <BrokenReferenceIndicator token={token} />
        <StyledTokenButtonText>{showValue && <span>{visibleName}</span>}</StyledTokenButtonText>
      </StyledTokenButton>
    </TokenTooltip>
  );
}
