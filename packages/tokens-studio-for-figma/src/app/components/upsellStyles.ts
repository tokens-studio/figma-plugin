// For a primary Button next to an offer: solid in the foreground colour, so the user's own action never looks like a
// door to Studio.
export const solidButtonCss = {
  backgroundColor: '$fgDefault !important',
  borderColor: '$fgDefault !important',
  color: '$bgDefault !important',
  '&:hover, &:focus-visible': { opacity: 0.9 },
};
