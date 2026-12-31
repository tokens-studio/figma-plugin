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
    marginLeft: '$4',
    paddingTop: '$1',
  },
});
