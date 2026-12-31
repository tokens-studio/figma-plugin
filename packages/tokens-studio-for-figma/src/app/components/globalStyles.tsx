import { globalCss } from '@/stitches.config';
import '@/app/assets/fonts/fonts.css';

export const globalStyles = globalCss({
  body: {
    fontFamily: '$sans',
    fontSize: '$xsmall',
    letterSpacing: '0',
    color: '$fgDefault',
  },
  form: {
    marginBottom: 0,
  },
  'button[disabled]': {
    opacity: 0.5,
  },
  'button:focus-visible': {
    outline: '2px solid $focus',
    outlineOffset: '-2px',
  },
  'body [role="menu"], body [role="listbox"]': {
    borderRadius: '$panel',
  },
  // Radix menus and selects use different box sizing and padding in the UI kit.
  // Keep the compact row height as a minimum so translated labels can wrap.
  '[role="menu"] [role^="menuitem"], [role="listbox"] [role="option"]': {
    boxSizing: 'border-box',
    height: 'auto',
    minHeight: '$controlSmall',
    padding: '$2 $3',
    lineHeight: 1.4,
    borderRadius: '$medium',
    overflowWrap: 'anywhere',
    alignItems: 'center',
  },
  // Align text in checkable menus, including unchecked rows and submenus.
  '[role="menu"]:has([role="menuitemcheckbox"]) [role="menuitem"], [role="menu"] [role^="menuitem"][aria-checked], [role="listbox"] [role="option"]':
    {
      position: 'relative',
      paddingLeft: '$6',
    },
  '[role="menu"] [role^="menuitem"][aria-checked] > span[data-state]': {
    top: 0,
    bottom: 0,
    left: '$2',
    width: '$5',
    alignItems: 'center',
  },
  '[role="menu"] [role="separator"]': {
    backgroundColor: '$contextMenuSeparator',
    margin: '$1 $2',
  },
  'input::placeholder, textarea::placeholder': {
    color: '$fgMuted',
    opacity: 1,
  },
  'textarea.input, select.input, input.input': {
    outline: 'none',
    padding: '$2',
  },
  '.input textarea:focus, .input select:focus, .input input:focus': {
    outline: 'none',
  },
  input: {
    background: '$bgDefault',
  },
  '.drag-over-item-grid-absolute': {
    position: 'absolute',
    content: "''",
    width: '5px',
    height: '24px',
    top: '0px',
    left: -'4px',
    backgroundColor: '$accentDefault',
  },
  '.drag-over-item-list-absolute': {
    position: 'absolute',
    content: "''",
    width: '100%',
    height: '4px',
    top: '-4px',
    backgroundColor: '$accentDefault',
  },
  '.scroll-container': {
    overflowY: 'scroll',
  },
  '.content::-webkit-scrollbar, .ReactModal__Content::-webkit-scrollbar,  textarea::-webkit-scrollbar': {
    width: 'var(--sizes-scrollbarWidth, 9px)',
  },
  '.overflow-x-auto::-webkit-scrollbar': {
    height: '9px',
  },
  '.content::-webkit-scrollbar-thumb, .overflow-x-auto::-webkit-scrollbar-thumb, .ReactModal__Content::-webkit-scrollbar-thumb, textarea::-webkit-scrollbar-thumb': {
    backgroundColor: '$borderMuted',
    borderRadius: '9px',
    border: '2px solid var(--figma-color-bg)',
  },
  '.content-dark::-webkit-scrollbar-thumb': {
    backgroundColor: 'var(--colors-contextMenuFgMuted, #000) !important',
    borderColor: 'var(--colors-contextMenuBg, #333) !important',
    borderRadius: '9px',
    border: '2px solid',
  },
  '#corner': {
    position: 'fixed',
    right: 0,
    bottom: 0,
    cursor: 'nwse-resize',
    pointerEvents: 'all',
  },
  '.color-picker .react-colorful': {
    width: '100%',
  },
  '.color-picker .react-colorful__saturation': {
    borderRadius: '$small',
  },

  '.color-picker .react-colorful__hue, .color-picker .react-colorful__alpha': {
    height: '$4',
    borderRadius: '$small',
  },

  '.color-picker .react-colorful__hue-pointer, .color-picker .react-colorful__alpha-pointer': {
    height: '$4',
    width: '$4',
  },

  '.color-picker .react-colorful__hue': {
    marginTop: '$3',
    marginBottom: '$2',
  },

  '.color-picker .react-colorful__alpha': {
    marginTop: '$2',
    marginBottom: '$3',
  },
  '.ReactModal__Content': {
    backgroundColor: '$bgSurface !important',
    borderRadius: '$panel !important',
    boxShadow: '$large',
    border: '1px solid !important',
    borderColor: '$borderMuted !important',
    overflowX: 'hidden !important',
  },
});
