import { styled } from '@/stitches.config';

export const StyledTokenGroup = styled('div', {
  display: 'flex',
  flexDirection: 'column',
  flexWrap: 'wrap',
  justifyContent: 'flex-start',
  variants: {
    displayType: {
      LIST: {
        flexDirection: 'column',
      },
      GRID: {
        flexDirection: 'row',
      },
    },
  },
});

export const StyledTokenGroupItems = styled('div', {
  display: 'flex',
  flexDirection: 'column',
  width: '100%',
  minWidth: 0,
  [`& > ${StyledTokenGroup}`]: {
    position: 'relative',
    marginLeft: '$4',
    paddingTop: '$1',
    // Draw the connector inside the existing indent without shifting the tokens.
    '&::before': {
      content: '""',
      position: 'absolute',
      pointerEvents: 'none',
      left: '-$3',
      top: 0,
      bottom: '14px',
      width: '$2',
      borderBottomLeftRadius: '$small',
      borderLeft: '1px solid $borderMuted',
      borderBottom: '1px solid $borderMuted',
    },
  },
});
