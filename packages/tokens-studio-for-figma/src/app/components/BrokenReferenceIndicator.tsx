import React from 'react';
import { SingleToken } from '@/types/tokens';
import { TokensContext, getResolvedToken } from '@/context';
import StyledBrokenReferenceIndicator from './StyledBrokenReferenceIndicator';

type Props = {
  token: SingleToken;
};

export default function BrokenReferenceIndicator({ token }: Props) {
  const tokensContext = React.useContext(TokensContext);

  const failedToResolve = React.useMemo(() => (
    getResolvedToken(tokensContext, token.name)?.failedToResolve
  ), [token.name, tokensContext]);

  if (failedToResolve) {
    return (
      <StyledBrokenReferenceIndicator />
    );
  }
  return null;
}
