import { IconButton } from '@tokens-studio/ui';
import { NavArrowDown } from 'iconoir-react';
import { styled } from '@/stitches.config';

export const GroupChevron = styled(NavArrowDown, {
  width: '$4',
  height: '$4',
  flexShrink: 0,
  variants: {
    collapsed: {
      true: { transform: 'rotate(-90deg)' },
    },
  },
});

export const StyledTokenGroupAddIcon = styled(IconButton, {
  opacity: 0,
  '&:hover, &:focus, &:focus-within': {
    opacity: 1,
  },
});

export const StyledTokenGroupHeading = styled('div', {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  '&:hover, &:focus-within': {
    [`& ${StyledTokenGroupAddIcon}`]: {
      opacity: 1,
    },
  },
});

export const StyledTokenGroupHeadingCollapsable = styled('button', {
  display: 'flex',
  alignItems: 'center',
  minHeight: '$controlSmall',
  minWidth: 0,
  padding: '0 $2',
  marginLeft: '-$2',
  overflowWrap: 'anywhere',
  borderRadius: '$small',
  '&:hover': { backgroundColor: '$bgSubtle' },
});

export const StyledTokenGroupHeadingButton = styled('button', {
  display: 'flex',
  alignItems: 'center',
  flex: 1,
  minWidth: 0,
  minHeight: '$controlMedium',
  padding: '$1 $2',
  textAlign: 'left',
  overflowWrap: 'anywhere',
  gap: '$2',
  borderRadius: '$small',
});
