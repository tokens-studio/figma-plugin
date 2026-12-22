// Styles from the "Plugin upsell, round 2" designs in Figma (file "Upsell 2").
// The user's own actions are solid black, secondary actions are ghost buttons, and purple is only a door to Studio.

// For a primary Button: solid in the foreground colour, so it never looks like a purple Studio door.
export const solidButtonCss = {
  backgroundColor: '$fgDefault !important',
  borderColor: '$fgDefault !important',
  color: '$bgDefault !important',
  '&:hover, &:focus-visible': { opacity: 0.9 },
};

export const fullWidthCss = { width: '100%', justifyContent: 'center' };

// Colours of the avatars in "People in this file". They stand for people, not for the design system.
export const AVATAR_COLORS = ['#3f6fd6', '#b5487a', '#4a8a4f', '#c27a1a', '#6b5bd2', '#2f8f9d'];

export function avatarColor(id: string) {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) % 997;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
export const numberWord = (n: number) => NUMBER_WORDS[n] ?? String(n);
