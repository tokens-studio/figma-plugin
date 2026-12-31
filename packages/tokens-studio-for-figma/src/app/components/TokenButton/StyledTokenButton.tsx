import { TokenTypes } from '@/constants/TokenTypes';
import { styled } from '@/stitches.config';

export const StyledTokenButtonText = styled('span', {
  color: '$fgDefault',
  padding: '$2 $3',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'flex-start',
  flexShrink: 0,
  textAlign: 'left',
  gap: '$2',
  fontSize: '$xsmall',
});

export const StyledTokenButton = styled('button', {
  position: 'relative',
  marginBottom: '$2',
  marginRight: '$2',
  backgroundColor: '$bgSubtle',
  '&:hover, &:focus': {
    backgroundColor: '$accentBg',
  },
  variants: {
    tokenType: {
      [TokenTypes.COLOR]: {
        [`& ${StyledTokenButtonText}::before`]: {
          width: '$6',
          height: '$6',
          flexShrink: 0,
          border: '1px solid',
          content: '',
          borderRadius: '$full',
          background: 'var(--backgroundColor)',
          borderColor: 'var(--borderColor)',
        },
      },
      [TokenTypes.GRADIENT]: {
        [`& ${StyledTokenButtonText}::before`]: {
          width: '$6',
          height: '$6',
          flexShrink: 0,
          border: '1px solid',
          content: '',
          borderRadius: '$full',
          background: 'var(--backgroundColor)',
          borderColor: 'var(--borderColor)',
        },
      },
    },
    displayType: {
      LIST: {
        width: '100%',
        margin: 0,
        borderRadius: '$small',
        backgroundColor: 'transparent',
        [`& ${StyledTokenButtonText}`]: {
          justifyContent: 'flex-start',
          minHeight: '$controlSmall',
          padding: '$1 $2',
          gap: '$3',
          overflowWrap: 'anywhere',
          '&::before': { width: '$5', height: '$5' },
        },
      },
      GRID: {
        borderRadius: '$medium',
        [`& ${StyledTokenButtonText}`]: {
          borderRadius: '$full',
        },
      },
    },
    active: {
      true: {
        backgroundColor: '$accentBg',
        boxShadow: '$focusMuted !important',
        '&:hover, &:focus': {
          boxShadow: '$focusMuted !important',
        },
      },
    },
    deprecated: {
      true: {
        border: '2px dashed $dangerBorder',
      },
    },
  },
  compoundVariants: [
    {
      displayType: 'LIST',
      tokenType: TokenTypes.COLOR,
      css: {
        width: '100%',
        '&:hover, &:focus': {
          backgroundColor: '$accentBg',
        },
      },
    },
    {
      displayType: 'GRID',
      tokenType: TokenTypes.COLOR,
      css: {
        borderRadius: '$full',
        backgroundColor: 'transparent',
        '&:hover, &:focus': {
          outline: 'none',
          boxShadow: '$tokenFocus',
          backgroundColor: 'transparent',
        },
        [`& ${StyledTokenButtonText}`]: {
          padding: 0,
        },
      },
    },
    {
      displayType: 'LIST',
      tokenType: TokenTypes.GRADIENT,
      css: {
        width: '100%',
        '&:hover, &:focus': {
          backgroundColor: '$accentBg',
        },
      },
    },
    {
      displayType: 'GRID',
      tokenType: TokenTypes.GRADIENT,
      css: {
        borderRadius: '$full',
        backgroundColor: 'transparent',
        '&:hover, &:focus': {
          outline: 'none',
          boxShadow: '$tokenFocus',
          backgroundColor: 'transparent',
        },
        [`& ${StyledTokenButtonText}`]: {
          padding: 0,
        },
      },
    },
  ],
});
