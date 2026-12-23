# @tokens-studio/figma-plugin

## 2.14.0

### Minor Changes

- 3710efd: Tokens Studio projects in Simple view: Manage themes now shows collections and modes. You can add, rename and delete them, reorder modes, pick the default mode and copy values between modes. The token set tree offers "Add collection" and "Add mode" instead of "New set", and renaming a set renames its mode or collection. A variable import fills the collections and modes the project already has, one collection at a time, and says which collection needs its default mode imported too. When Tokens Studio refuses a change, the plugin explains why in its own words and reloads the project.

  Variable imports also change for other projects:

  - Tokens Studio projects: Import all and Update all now save changed values to Tokens Studio, one token at a time. An imported theme that already exists keeps its Tokens Studio id and style references, so updating it no longer fails.
  - Every sync provider and local tokens: a set that a theme selects from another mode (as a source, say) is no longer read as the old name of a renamed mode, so Import all no longer deletes it.
  - Every sync provider and local tokens: reordering sets keeps a set that was added after the reorder started, rather than dropping it.

### Patch Changes

- 1791322: Fix tokens stored in the Figma file not being saved, or missing after reopening the plugin, once the token data gets close to Figma's 100 kB limit per entry. Files that open without tokens because of this show their last saved tokens again, as long as the file still holds that save. The size shown in the footer now matches what Figma stores.
- f078034: Fix token edits not being saved while the apply button is set to "Apply to document". Edits made in the token dialog, such as variable scopes and "Hidden from publishing", were lost when the plugin was closed before applying. With JSONBin or generic versioned storage, each edit is now also sent to the remote storage right away, as it already was with the other apply settings.
- c9cc430: Tokens Studio projects: new tokens, token sets, themes, collections and modes, and new orders of sets and modes, show at once instead of after Tokens Studio answers. Changes go to Tokens Studio one after another in the background. When Tokens Studio refuses one, the plugin takes it back out and says what failed. A change made on top of one that is still on its way, such as editing a token right after creating it, goes to the right item once Tokens Studio has assigned its id.
- 0c0ba8b: Renew an expired Tokens Studio sign-in before listing projects, resolving tokens on the server, exporting variables and looking up theme groups, instead of sending the expired token.

## 2.13.5

### Patch Changes

- 8021be5: Creating an annotation now shows an error message when its fonts fail to load, instead of failing silently.
- eb9bed4: Updated several vulnerable dependencies flagged by Dependabot.
- efc710e: Shadow tokens that use the DTCG `offsetX`, `offsetY` and `inset` keys now export to Figma effect styles with all their properties, instead of creating an empty style. Their offsets also show in the token tooltip and the edit form.
- a7e5a40: Fixed Tokens Studio sync failing with "Failed to fetch project data from REST API" a day after signing in. The plugin now renews the sign-in before pulling and retries once when the server rejects an expired token. When the sign-in has really ended, it asks you to sign in again instead of pointing to your subscription, and a project that syncs Figma variables now says it cannot be pulled as tokens.

## 2.13.4

### Patch Changes

- de78bf4f6: Bitbucket sync settings saved in a Figma file now only keep the fields needed to find the sync, and no credentials. Files saved by older versions are cleaned when the plugin opens.

## 2.13.3

### Patch Changes

- 210d82c2e: Gradient styles whose colors reference other color tokens are now created when syncing with Tokens Studio, with each color stop bound to its variable. Previously these gradient styles weren't created at all.
- 5d0c334bc: Fixed border tokens applied to a single side (top, right, bottom or left) setting raw values instead of binding to variables. The side's stroke weight and the stroke color now use the variables of the width and color tokens the border references, as they already did for borders on all sides.
- 7e3cc255d: Fixed Tokens Studio platform projects updating layers when the plugin opens or a token changes, without Apply being pressed. Server-resolved values are still loaded, but layers now only change when you apply tokens.
- e6c68721e: Fixed exporting styles from themes to Tokens Studio sending every selected theme once per theme. Each theme is now sent once, after all styles exist, and refused themes are reported in one message.
- c3e604e5f: Fixed typography tokens not applying with Tokens Studio sync: font family, text case and text decoration were dropped when the server returned a typography value in an unexpected format, so the text layer stayed unchanged.

## 2.13.2

### Patch Changes

- 83a88ba6a: Fixed the token edit form closing right after it opened when choosing Edit Token or Duplicate Token from a token's right-click menu.

## 2.13.1

### Patch Changes

- c271191d2: Importing variables while a file syncs with Tokens Studio now asks for confirmation first. The import creates token sets, tokens and themes in the connected Tokens Studio project straight away, and the confirmation says so, names the branch and shows how many sets, tokens and themes it can add. Cancelling leaves both the plugin and Tokens Studio unchanged. Other sync providers are not affected.
- ed5c48333: Fixed GitHub sync sometimes failing with "Unable to connect to GitHub" for repositories with many files.
- 334862f38: Import Figma TIMING and EASING variables as duration and cubicBezier tokens.
- bbfe20f1c: Importing variables no longer turns existing font weight tokens into `px` dimensions or numbers. They stay unitless `fontWeights` tokens, and only their number is updated. A number variable scoped to font weight alone, or a string variable scoped to font style alone, is always imported as a `fontWeights` token, without `px` or `rem` conversion. The import also skips Figma's default metadata (all scopes, not hidden from publishing) unless a token had other values for it, and tokens no longer show up as updated when nothing changed in Figma.
- 6b3562288: Fixed documentation layers (value, raw value, name, description) staying empty when the token's value is `none`.
- 31c2980ae: Fixed the plugin freezing briefly on large token sets whenever the Figma selection changed, after applying a token, when opening or closing the token edit form, or when collaborators edited the file. These freezes made token tooltips show up late or not at all. Each selection update now takes a fraction of the time, and remote edits outside your selection no longer refresh it.
- 89e49cda6: Fixed several issues when importing variables. Updating or creating a single token in the import dialog now writes to the token's own set instead of the currently active set, and no longer removes same-named rows of other sets from the dialog. Value changes in a collection that was renamed in Figma are now applied on "Import all" instead of being silently dropped. Updated tokens now keep their Tokens Studio id and other plugin metadata instead of losing it on import.

## 2.13.0

### Minor Changes

- 30408a5dc: Add support for exporting extended (child) variable collections for Figma Enterprise users. Extended collections inherit variables from a parent collection and can override specific values per brand or theme, enabling scalable multi-brand design token systems directly in Figma.

### Patch Changes

- 0094104ad: Exporting tokens to Figma variables no longer reshuffles your themes file. New variables are added at the end, existing ones keep their place, and references to deleted tokens are cleaned up.
- 5b6b0207c: Tokens Studio now has a Free plan, and this adds support for it: organisations on the Free plan can sync their projects with the plugin, and manage themes and export them to Figma variables in those files. Other Pro features still need a paid plan, and organisations on a Variables plan can't sync here.
- 295866cf6: Color tokens using `rgba`, `combine_alpha` or `set_alpha` with references now export as Figma variables linked to their color and opacity variables.
- 8469855f9: Fixed token value tooltips appearing late or not at all when hovering tokens in large token sets. Hovering a token no longer re-renders every other token in the list, and neither does changing the selection or applying a token.

## 2.12.1

### Patch Changes

- 8ad16a0e3: Add deprecated token state with visual indicators and bidirectional sync to Tokens Studio, including metadata for severity, replacement tokens, and removal timelines.
- 5c7fe785f: Add gradient token type support (Tokens Studio users only): create, inspect, and export gradient tokens as Figma paint styles.
- bbb69632d: Add Prompt to delete stale Figma variables when exporting color tokens that have been converted to gradients. Figma variables can't hold gradient values, so a bound variable from a previous export keeps overriding the new gradient style on any layer that uses it. The export flow now scans for these mismatches and shows a checkbox confirm so you can clean them up in one step.
- 09b51eff2: Added support for motion, duration, and cubicBezier token types. Duration and cubicBezier tokens can now be exported as native Figma motion variables (Number/Time and Easing) — a new "Motion" checkbox in the variable export options controls the export.

## 2.12.0

### Minor Changes

- da5151c98: Duplicating a token or a token group no longer closes the set picker after every click. The picker is now a proper multi-select panel that stays open while you tick sets, has a search field at the top to filter long set lists, and a select-all toggle that acts on whatever the search currently shows.

### Patch Changes

- 246098691: Fix the default preset's box shadow token using `$type` instead of `type` for the shadow type of its individual layers, a leftover from the DTCG migration. The layer type was unreadable, so every layer was applied as a drop shadow instead of one drop and one inner shadow.
- a3d0273c0: Optimize variable export process for faster performance on large token sets.
- e70f7ec5d: Fix legacy↔DTCG token format conversion on GitHub silently committing only $metadata.json without rewriting any token files.

## 2.11.12

### Patch Changes

- 70fbb0718: Fixed GitHub multi-file sync losing newly created empty token sets: pushing now writes the set's file to the repository (and deletes it when an empty set is removed), so the set no longer silently disappears after reopening the plugin.

  Fixed GitHub/GitLab/ADO/Bitbucket sync so successful pushes clear the "unsynced changes" indicator and no longer produce empty commits.

- 84c7af725: Fix Figma variable export writing the same values to every mode of a multi-mode theme group (Tokens Studio OAuth). Server-resolved token deltas are now fetched per theme so each mode resolves independently. Also fixes the analogous by-sets export where active-theme values could leak into unrelated sets.
- ca9b4ebda: Fix Export to Variables writing malformed font-family values (e.g. `[Arial`) when a font-family token's resolved value is an array-shaped string. The bracket-shaped form (`["Arial","Helvetica"]`) is now normalized to the first entry, with JSON parsing so quoted family names containing commas survive intact.

## 2.11.11

### Patch Changes

- 7d16e24d9: Fixed a bug where switching branches in the Studio provider could apply token edits to the previously selected branch instead of the one shown in the plugin.

## 2.11.10

### Patch Changes

- e17e02d8c: Background blur tokens now bind the radius as a Figma variable instead of a static value, consistent with how box shadow effects handle variable binding.
- c831c61a3: Fix tokens edited via the JSON editor not being persisted to local document storage, causing them to be lost when the plugin is closed and reopened
- d90271f86: Fixed the loading bar getting stuck on "Hold on, updating…" after operations finished, especially when exporting variables on files with font-family tokens.
- 97c55cafa: When you delete a token, we now ask you if you want to delete the associated variable in Figma
- e15a93048: Color token modifiers are not available to Studio users, so the modifier section is now hidden when the active storage provider is Studio. Instead, Studio users would use TokenScript, read more at https://documentation-v2.tokens.studio/getting-started/glossary.html#schema-defined-function
- 1c881fd40: Fixed tooltips sometimes getting stuck on screen after moving the cursor away.
- c897e2ec2: We have updated our Terms and Conditions, which will come into effect on August 14th, 2026. The changes include adding a new Subprocessor (Render.com) and improvements around our license portal. This notice is dated July 15th, 2026.
- 058256e01: Opacity modifier changes are now correctly detected in the sync diff and will appear as pending changes ready to commit.

## 2.11.9

### Patch Changes

- 6a594cfe8: Fixed two issues affecting typography tokens for Studio platform users: typography tokens referencing server-resolved values were not resolving correctly, and even when resolved they did not visually update text layers on apply (font, size, line height and other properties were silently dropped until a manual pull).
- 1876bc42c: implement two-way sync between Figma plugin and Studio platform — theme mutations (create, update, delete, style/variable assignments, disconnects, renames) are now automatically pushed to the Studio REST API in real time
- 8a9c5e0e7: Improved Studio platform sync token refresh so users are no longer logged out after certain days of inactivity

## 2.11.8

### Patch Changes

- 2f90c0b0f: Fixed an issue where duplicate Tokens Studio OAuth providers were created and persisted in the storage when switching branches, causing visual and functional duplication in the Sync Settings.
- 8d3ea2f82: Fixed an issue where tokens using complex modifiers (such as `set_alpha`) were incorrectly exported as white or caused errors in Figma variables. This update ensures that the accurately resolved values visible in the Studio UI are correctly preserved during the export process for Tokens Studio OAuth users.

## 2.11.7

### Patch Changes

- 6b939f9c4: Introduced server-side token resolution for Tokens Studio OAuth projects, leveraging our gRPC-backed engine to provide more accurate, theme-aware token values directly within the plugin.

## 2.11.6

### Patch Changes

- 87ff6386c: Fixed an issue where tokens imported from Tokens Studio were incorrectly recognized as custom tokens due to type name mismatches (e.g., 'space' vs 'spacing', 'size' vs 'sizing').
- 38e5b4e4a: Fixed an issue where token set folder structure was lost when pulling tokens from new Studio OAuth.

## 2.11.5

### Patch Changes

- e0ad95d87: Add ability to pull Variable Scopes and Code Syntaxes from New Studio, when pulling tokens.
- 1d5c60fde: Support per-mode `baseFontSize` resolution via aliases, ensuring correct rem-to-pixel scaling when exporting variables across different themes. Also includes improved handling of numeric/aliased font sizes in variable exports and more robust testing for dimension conversions.
- b0e1563de: Fix tracking and mapping of radial gradient tokens to properly apply radial transformations in Figma

## 2.11.4

### Patch Changes

- 897f1dc37: Add ability to filter token sets(enabled/disabled/reference) when editing a theme
- 2a9d75970: Add ability to fetch tokens, sets and themes from the new Tokens Studio platform.

## 2.11.3

### Patch Changes

- aa7554eed: Fixed a bug with Studio sync's access rights
- 8a546f260: Add SlotNode support so theme propagation and token persistence work correctly on Figma Slots

## 2.11.2

### Patch Changes

- 0d48bf518: - Added the Subscription tab, enabling users to log into their Tokens Studio account
  - Users will automatically receive Pro access in the plugin based on the plan associated with their Studio account.

## 2.11.1

### Patch Changes

- bbad7157d: Fix gap token deselection when left-clicking. Previously, left-clicking a gap token to deselect it would incorrectly attempt to remove the first property instead of the property that actually has the token applied. This caused the gap value to disappear from Figma's side panel while the token remained active in the inspect panel. The fix ensures that the correct property is toggled when deselecting tokens.
- c3f4d248b: Variable scoping enhancements -

  - Add support for hiddenFromPublishing
  - Add support for selecting no scopes in a token
  - Fix font weight token scoping bug when weight is set to a string

- 9f504f99e: Fix bug where deselecting padding tokens via "All" option incorrectly removes gap from Figma side panel
- 4ca80838e: Fix tooltip display when token resolved value is 0

## 2.11.0

### Minor Changes

- ce30e3776: Add Support for Figma Variable Scopes and Code Syntaxes

  - Added support for Figma Variable Scopes and Code Syntax (Android, iOS, Web).
  - Enabled seamless export and import of variable metadata across themes.

### Patch Changes

- 2307b3ba0: Add gradient export as styles option - users can now export color tokens with linear-gradient values as Figma styles by enabling the "Gradients" checkbox in the Styles section of the export options.
- f25568be0: Increase Bitbucket branches API request to 100 so that more number of branches fit in the list of branches.
- 666ca15e7: Fix token changes bleeding between branches when creating new branch from different source or switching branches
- 0809774db: Fix Exporting of Gradient Tokens as styles when trailing spaces exist
- d8b120e3d: Add provider selector to StartScreen with automatic token pulling and theme selection

  - Added Select dropdown to StartScreen showing saved sync providers when available
  - Providers can be selected directly from the start screen without navigating to Settings
  - Selected providers automatically pull tokens without confirmation dialogs
  - Auto-selects first theme from each theme group when no prior theme selections exist
  - Maintains backward compatibility with existing error handling and retry mechanisms

- f9a3f61de: Set default format of the plugin to DTCG

## 2.10.9

### Patch Changes

- 8fbc48fe6: Fix: Bitbucket alphabetical reordering of token sets on sync, makes branch selection dropdown scrollable and searchable for all remote branches.
- 5a6d25eb0: Adjusted generic versioned storage to store additional headers in clientStorage instead of sharedPluginData.

## 2.10.8

### Patch Changes

- c49aa807b: Fix: Trigger document update when importing variables to ensure they persist in local storage
- a65098248: Add search functionality to the Export to Figma dialog for filtering themes and sets
- 0aa9dcf87: Add error handling for failure when writing to client Storage property in Figma
- 0ecc24430: Switch to first imported token set when current set is not in imported sets after variable import

## 2.10.7

### Patch Changes

- 5d39f05db: Fix variable export regression for external library variables introduced in v2.10.6. Removed overly strict validation that was filtering out remote/library variable references. Added fallback mechanism in `updateVariablesToReference` to find variables by name when import by key fails. This restores the ability to properly attach variable references from published libraries in non-local setups.
- 5b8b9ce70: Fix bug where tokens were incorrectly resolved during export when expand options are enabled. When using "Export to JSON" with options like "Expand Typography" enabled, alias tokens (references like `{typography.heading.h1}`) will now keep their references instead of being resolved to actual values. This preserves the token relationships needed for downstream processing pipelines.
- feff2515f: Fixed an issue with spacing tokens that are set to AUTO and switch back to a number/dimension value, which caused other token changes to be ignored. Contributed by lethxrgy1
- ae37b3106: Remove Storyblok integration and changelog dialog feature. The changelog dialog functionality has been removed and can be brought back with a different system in the future.
- a07afc516: Add support for vertical trim (cap to baseline) on boolean tokens. Boolean tokens can now be applied to text nodes to enable or disable leadingTrim (vertical trim) feature in Figma.

## 2.10.6

### Patch Changes

- f92a70b74: Improve variable creation performance with batching, and tighten progress tracking; fix theme token-source handling.

  - Added batching for variable creation to avoid memory-related issues.
  - Faster alias linking and caching for imports.
  - Clear progress phases and accurate counts.

- f92a70b74: Fixed an issue that caused the plugin to stay in readonly mode

## 2.10.5

### Patch Changes

- 96d1b6111: Fix letterSpacing value 0 being omitted from exported tokens. Changed truthy check to explicit undefined check in convertTokenToFormat to include falsy values like 0.

## 2.10.4

### Patch Changes

- 3db28e694: Fixed an issue that caused the plugin to stay in readonly mode

## 2.10.3

### Patch Changes

- 2dceaf0e3: Fix base URL for github enterprise API calls
- d4140d9b8: Enhanced UI display for rem values to show pixel equivalents based on current theme baseline font size. Token tooltips and inspector now display rem values as "1rem (16px)" format.
- d4140d9b8: Fix font size token export for different typography baselines across themes

  When exporting tokens with expandTypography enabled, composite tokens (like typography tokens) now correctly use resolved values from the provided resolvedTokens array instead of the original unresolved token values. This ensures that font size tokens and other properties within typography tokens reflect the correct baseline values for each theme when tokens are resolved per theme.

- d4140d9b8: Fixed multi-theme variable export to use correct base font size per theme for rem conversion. Previously, when exporting multiple themes simultaneously, all themes would use the base font size from the currently active theme due to shared TokenResolver state.

## 2.10.2

### Patch Changes

- 8552d66ec: Revert all Pro access.

## 2.10.1

### Patch Changes

- 993c27c67: Add feature flag to disable license key check

## 2.10.0

### Minor Changes

- 630b06d29: **Swap Figma variable modes**

  The plugin can now automatically switch Figma's native variable modes when you change themes, keeping your variables in sync with your active theme.

  **What's new:**

  - **Automatic mode switching**: When switching themes, the plugin updates Figma's variable modes to match the selected theme
  - **Configurable setting**: Toggle "Swap Figma variable modes" in the plugin settings (bottom right) to enable/disable this behavior (enabled by default)
  - Validates that collections and modes exist before switching, with helpful error notifications when something goes wrong
  - Works with Selection, Page, and Document update modes

### Patch Changes

- 7ba4299e8: Add immediate loading indicator when switching Git branches to provide instant user feedback
- c3c219ac0: Fix ESC key behavior in Manage Themes modal to only close the theme editor when editing a theme, not the entire modal
- 043f08782: Show specific token name in delete token confirmation dialog instead of generic "this token" text
- faaee7b58: Tokens that have a value of 100% will now apply as "fill container" for auto layout frames, or stretch the width of the parent for regular frames
- aefd08dc3: Fix inconsistent variable reference behavior when not using theme groups

  When exporting tokens to variables without theme groups, variable references now correctly prioritize variables from the same collection instead of always using the first match found globally. This ensures Theme B displays its own primary color rather than incorrectly showing Theme A's primary color.

- 21bd14ef9: Fixes an issue where a non existent file is not created in Gitlab when setting up a sync.
- b79391dbe: New token sets are now enabled by default instead of disabled when created
- be28ebdcd: Separate "Load from preset" into its own action in the tools menu. Split the combined "Load from file or preset" dropdown into two distinct menu items: "Load from file/folder" and "Load from preset", each opening their own focused dialog.
- 2b8f9393a: Fix text style import issues with Figma variables and font weight matching

  - Fixed broken typography tokens showing {undefined} when importing text styles that use Figma variables
  - Text styles with variables now properly create tokens with the variable's actual values instead of showing {undefined}
  - Font sizes, line heights, and spacing values are now correctly imported as numbers instead of strings
  - Typography tokens now fall back to raw values when referenced tokens don't exist, preventing undefined references

- f0eed3004: Fix issue in Bitbucket where branch names with slash are not processed

## 2.9.0

### Minor Changes

- be9927391: **🎯 Auto-apply theme on component drop**

  Introducing an exciting new feature that streamlines your design workflow! You can now automatically apply the current theme when inserting component instances into your Figma designs.

  **What's new:**
  No more manual token application after dropping components - they instantly inherit your theme styling

  - ✨ **Smart theme application**: Automatically applies tokens from your active theme to newly inserted component instances
  - ⚙️ **Configurable setting**: Toggle "Auto-apply theme on drop" in the plugin settings (bottom right) to enable/disable this behavior

### Patch Changes

- d10481dcd: Add regex toggle to bulk remap feature. Users can now enable/disable regular expression matching in the bulk remap modal, with literal string matching as the default.
- 3eca8b10a: fix: prevent unnecessary variable alias recreation

  Add optimization to skip variable updates when alias already points to the correct target variable. This means your variablres should no longer show up as changed in Figma if their value stayed the same.

- d10481dcd: Fix bulk remap breaking token connections when using special regex characters like ".." to "."
- cc2ddc464: Add ability to create empty file, folders or branch in a repository when setting up a new sync provider
- 2215180b6: Fix Enter key to submit rename forms by connecting input fields to their forms using the form attribute
- aba049033: Fix token duplication bug where tokens were duplicated to source set even when deselected. Now tokens are only duplicated to explicitly selected token sets, allowing users to exclude the source set from duplication.
- f40af0160: Fixed a bug that caused the blue dot to remain visible when renaming a token set
- 3eca8b10a: fix: improve variable precision handling and prevent unnecessary updates

  Changed color and number variable precision handling from rounding to clipping for more consistent behavior. Numbers now normalize to 6 decimal places and variables won't update unnecessarily when normalized values are identical. This reduces flickering and improves performance by preventing redundant Figma API calls.

- 375c1eef1: Add support for radial and conic gradients in addition to linear gradients. The plugin now supports:
  - `radial-gradient()` CSS syntax mapped to Figma's GRADIENT_RADIAL type
  - `conic-gradient()` CSS syntax mapped to Figma's GRADIENT_ANGULAR type
  - Backward compatibility with existing linear gradient functionality
  - Updated reference token extraction to work with all gradient types
- b984e5596: Add regex pattern support to Living Documentation feature. Users can now toggle between simple "starts with" matching and regex patterns for filtering tokens when generating documentation. The regex toggle is disabled by default to maintain backward compatibility.
- d37d54baf: Change typography visual preview from "aA" to "Aa" in documentation and inspector components
- aeaa957db: Fix bitbucket sync issue some users are facing with new API tokens

## 2.8.0

### Minor Changes

- b3495e70b: Atlassian is deprecating Bitbucket's App Passwords. As we were using this, we now offer the option to enter an API token instead. Existing App password setups will still work until June 9th, 2026. We added a migration warning, any new Bitbucket sync providers will need to use API tokens. Existing ones can still use App passwords, but we recommend switching over. Read more: https://docs.tokens.studio/token-storage/remote/sync-git-bitbucket

### Patch Changes

- b497582dd: Add the ability to retry fetching tokens while pulling tokens from sync providers

## 2.7.1

### Patch Changes

- df73b78f6: Fixed an issue that caused themes to be duplicated when reordering in the Manage Themes dialog

## 2.7.0

### Minor Changes

- 6fe053493: When importing variables you now have the option to selectively import collections. Simply de-select the collections or modes you dont want to import, or toggle all.
- f308155a9: Add optimisations to Github sync where only the token sets or themes which are updated are pushed instead of pushing all the files when syncing with Github

### Patch Changes

- 7275dbe45: Fix to display border radius and border width tokens as tokens in the Inspect Panel in the plugin, instead of variables.Only native variables applied from Figma will be displayed as variables.
- 4a9bdfb51: Fix issue of border width not applying as variable in Figma for non-rectangular shapes like ellipses, ovals or text nodes.
- 705979206: Display Number tokens without literals as an integer in json format of tokes in line with DTCG specs.
- b6b510dbc: Add search functionality to Manage Themes dialog making it easier for you to find the sets that you want your themes to use.
- 1713750a2: Fix missing pull confirmation dialog when switching to Tokens Studio sync provider. Users are now prompted before their local tokens are overwritten when syncing with Tokens Studio, providing the same protection against accidental token overwrites that other sync providers already have.
- f639cfe49: Improve handling of renamed Figma variable collections and modes. The plugin now updates existing themes and token sets to match the renamed collections and modes, instead of creating new ones earlier.
- ef2df3387: Enhance error messages while syncing tokens to display pertinent issues occuring to the users
- d2af08885: When applying documentation tokens for values of composite tokens (typography, shadows, etc), we now properly format those, instead of displaying a JSON string.
- ca73e4b7b: Reimplemented the branch switcher and added a Search that allows you to find and create specific branches easily.

## 2.6.2

### Patch Changes

- 3f834212: Add ability for users to set custom base URL while setting up their sync with the Studio App.
- dcb46c7f: Fixed duplicate commits when creating a new set, adding it to theme and then syncing with Gitlab
- 3486fe77: Fixes an issue where tokens aren't saved when the Preset file is loaded, until the 'Apply To' button is clicked.

## 2.6.1

### Patch Changes

- 866068b9: Fix to roll back a patch for large token sets' export to variables in Figma.

## 2.6.0

### Minor Changes

- da152555: Add OKLCH color support in linear gradients. OKLCH colors are now supported in linear-gradient color strings, extending the existing support for RGB, HSL, and hex colors.

### Patch Changes

- f7c6a7d5: Fix issue of the plugin crashing when exporting large token sets(1000+ tokens) to variables in Figma.
- ef2d7774: When you create Variables we now remember the choice of theme you made on that file on subsequent runs

## 2.5.2

### Patch Changes

- 12c166e2: Add Alt+click functionality to collapse/expand all token set folders at once. Users can now Alt+click (Option+click on Mac) on any folder in the token set tree to toggle all folders, similar to the existing behavior in token listings.
- 208baa07: Change default export mode from single file to multiple files
- 246c2f0b: Fix issue where the “Recover local changes” prompt wouldn’t appear after closing the plugin with unsaved changes while using remote sync providers, unless the user clicked on 'Apply to Selection'
- d3765b56: Add retry button to token loading error callout. Users can now retry loading tokens when encountering connection errors, in addition to entering new credentials. The error messaging has also been improved to better distinguish between credential and access issues.
- 0760abcc: Fix display of empty braces message to user when studio sync or pull fails.
- f6312a0f: Fix an issue of loading tokens upon the start of the plugin, even when credentials are correct.

## 2.5.1

### Patch Changes

- 1076e494: Fixed a bug with remote storage providers and our check for recovering local changes causing the Enter credentials to be shown

## 2.5.0

### Minor Changes

- b66441e5: We now compress Figma's shared plugin data for tokens and themes values stored on the document, significantly reducing file sizes for very large token sets.

### Patch Changes

- 68fd997c: We changed search! When you search, you now also search across all token sets, making finding the needle in the haystack much easier. We also show the count of tokens found. Note that Search now also fiters the set list on the left, making it easy to find the set you're looking for.
- e667cd09: Fixed an issue where if your font family was a number we'd be stuck generating variables

## 2.4.2

### Patch Changes

- 6559565c: Add line numbers to the tokens JSON editor
- 5c6a3deb: Add warning info when deleting a set when user is synced with the Studio platform
- 655f910b: Fixed importing text styles that reference variables in properties like font style, font weight, fontSize, lineHeight, letter Spacing, and paragraph Spacing"

## 2.4.1

### Patch Changes

- 476cf137: Fix unintended JSON file deletion during gitlab single file tokens sync
- d2174fa0: Fix mapping of variables to theme when themes are created via import of variables.

## 2.4.0

### Minor Changes

- 7ef0d006: Add ability to create themes when importing when importing variables from the figma file into the plugin

### Patch Changes

- 15338342: fix a bug where gitkeep file was being created in every commit in Gitlab repo.
- 4bcd1efb: Fixes the default format of tokens to DTCG when tokens are synced froM Tokens Studio Platform.
- 259afac3: Fix issue where pro features are not activated for users using Tokens Studio sync with a valid API Key from the platform.

## 2.3.3

### Patch Changes

- 10a77c18: Increase Tokens Studio tokens set sync limit to 1000
- b87340e5: Fixes an issue where a user is unable to apply a linear gradient fill via a composition token.

## 2.3.2

### Patch Changes

- e15ba659: Raise limit for token sets to 100 when syncing with Tokens Studio provider

## 2.3.1

### Patch Changes

- daba40ff: Fix issue of lingering gitkeep files in non-empty gitlab directories
- 7ba9f467: Fix Tokens Studio sync missing theme metadata
- b08d2fde: Fix application of paragraph Indent property via typography tokens
- 35a0281d: Fix import of decimal values when importing styles and variables
- 62dced00: Fixes an issue in Gitlab sync where the Initial commit message caused an error due to non-conformance with the user's comapany's commit message rules.
- c83b514e: Fix ability to add a token with empty or nested empty token groups

## 2.3.0

### Minor Changes

- 8cbef622: Improved Tokens Studio Sync provider creation and updated Tokens Studio SDK to the latest version

### Patch Changes

- 41f7e340: Fix for linear gradient start/end points being outside the node bounding box when using angles that aren't divisible by 45.
- a60aa4d5: Fixes an issue where a typography token applied with exported variable is not displayed in Figma.

## 2.2.3

### Patch Changes

- 01ccff2a: Fixes an issue when updating a token's value from a reference to a hard value, the check we introduced in the last release caused those to not be updated (and only worked when changing to another reference).

## 2.2.2

### Patch Changes

- 23caccde: Fixes sync with Bitbucket provider:

  - Pull when the option is to sync with a single file was not working
  - Push was removing all other .json files in the selected folder (either root of the chosen folder)

## 2.2.1

### Patch Changes

- 1af628f1: fixed an issue with pulling token sets from Bitbucket when multi-file sync is enabled, wherein all the token sets were not being pulled.
- fdfc7be2: Disable cache for Bitbucket
- 04f3fa67: When updating variables we now properly check if the variable needs to be updated, which fixes an issue where Figma was showing library updates even though the values were the same

## 2.2.0

### Minor Changes

- da1886da: Re-introduces "Update styles". If enabled, the plugin will update any local styles when token values or themes change. By default, this setting is off. It's available from the gear menu in the bottom right

### Patch Changes

- 80a5a92b: Fixed an issue where sometimes duplicate sync providers would show up
- 4fd3f9b1: fix(tokenState): setTokensFromVariables description comparison
- 7be0b29d: Fixed an issue where referencing a gradient would result in an empty color style; now the style correctly resolves to the gradient.
- a6eb07de: fixes a bug where applying a typography token to a text node would override individual property changes (like font size or font family) when "Apply to selection/page/document" is clicked.

## 2.1.1

### Patch Changes

- f6398c7a: Fixed an issue introduced in 2.1.0 that sometimes caused the order of token sets to not be as expected, meaning sets that acted as overrides didn't correctly get calculated.
- fe94d6a3: Resolved an issue with Bitbucket sync where deleted sets were still being reflected in the tokens repository.
- bf8c185a: Fixed a bug where applying themes using "Prefix styles with active theme name" didn't correctly apply the right styles.
- cddfb5ba: Fixed an issue with "zombie variables". Basically, even though a Figma file shows 0 variables, Figma's plugin API will sometimes tell us there's variables existing - probably ones that existed in the past but should be deleted - Figma seems to report those as existing still. This led to issues around applying and referencing variables where we'd point to those zombies. We now correctly check if the variable's collection still exist, and only then use those as references.

## 2.1.0

### Minor Changes

- 0bc599e0: Changed logic around how we create styles or variables around Theming, as well as the logic around token sets and themes. 2.0 introduced some changes that made the whole process more strict. This change now changes things the other way around, we're less strict. Basically, if you export themes and you are exporting multiple themes at once, we now look at the overall configuration of token sets and pass these on as tokens to use for resolution. Meaning, you should not run into issues where you have broken references anymore just because a token set was disabled. If a set contains a token - even if the set is disabled - we will use it to resolve references.
- e1838a32: Fixes issue where styles are not applied in Figma, when user exports Token Sets as Styles

### Patch Changes

- 417df53c: Raise limit for tokens in Tokens Studio sync to 3000 tokens per set
- 087b4c1e: Fixed an issue around variable creation where if numerical weights were used we'd display an error that we're unable to apply the font. We now changed this to properly load all weights of the font family and then create styles correctly with variable references to the numerical weight variable
- 2c60963c: Changed logic when "Remove styles and variables without connection to a token" is enabled where we now look at all created tokens in this session and remove them, instead of looking at each theme individually
- a81b9a9f: Add missing padding to list of token sets in Export Token Sets Tab
- fd68d5a5: Prevents falsy errors from displaying when pushing to GitLab and ADO
- 087b4c1e: Fixes variable creation of color token was using a modifier and using a reference. We now correctly create a raw hex value as Figma doesn't have modifiers. Before we falsely used a reference without the modifier applied
- 8f97ea63: Optimized the speed of importing variables. Importing should now feel drastically faster

## 2.0.3

### Patch Changes

- 9f8c0360: Fixes an issue where applied styles are not displaying in Figma, when the themes have been exported as non-prefixed styles from the plugin.

  Fixes the issue where applied styles are not displaying in Figma, when the themes have been exported with both 'prefix styles with active theme name' and 'ignore first part of token name for styles' options have been checked

## 2.0.2

### Patch Changes

- 1784f101: Fixes issues when synchronizing data with GitLab, which prevented creating new branches on the fly and switching between single and multi-file setups.
- 2dc668cc: Fixes the issue where only active themes were being exported as styles, even when multiple themes were selected in the options modal.

  Fixes the problem where applied styles were not being displayed in figma when the core/global theme was being activated.

- 22018a93: Fix a visual bug in the Resolve Duplicate Tokens modal

## 2.0.1

### Patch Changes

- 27d40280: Fixed several issues related to Azure DevOps related to pushing and creating branches other than the default one as well as switching between single file and multi file.
- dcb41eb1: Fixed an issue with Bitbucket sync that caused sets that are in folders to not be pulled correctly
- 3405929e: Fixed an issue with UI appearing broken, related to the debug session recording feature

## 2.0.0

### Major Changes

- 9c409b487: We now support the W3C Design Tokens Community Group format! The plugin offers a way to convert your tokens to the new format for remote as well as locally stored tokens. We also auto-detect if you're using the new format in your token files, and will use that format.

### Patch Changes

- 7ff4131a9: You can now use `rem` units in letter spacing tokens
- 61673a6d1: Fixes an issue where duplicating a token to another set incorrectly displayed an error message about token names needing to be unique.
- 9ce1434a3: Opacity tokens are now being created properly in Figma and are being applied as variables when available
- 7ffc30f7e: You can now set max width and height tokens on component instances (not on their children)
- 7181b1870: Prevent token names from containing { or } or starting with $
- 467569b42: Fixes an issue that caused going from URL storage to Local storage to be in read-only until plugin restart
- 890c5b204: Non-local variables: You can now create variables that reference variables from other files, as long as you're using Themes and your variables are attached to tokens.
- 171823b7b: Fixed an issue that caused updating tokens that contained a modified reference to update multiple modes at once, instead of just the affected one.
- cdb570853: Using Select all in Inspect view when you were using a filtered view is now correctly only removing tokens that were selected, instead of all.
- 325d7d2d9: Color styles now contain a color variable as a value if the value is a pure reference to another token and that token is attached to a variable via Themes
- ffe0d6cc5: Allow users to export variables based on selected sets and export options
- 7ff4131a9: You can now use negative % values in line height tokens
- 3728cc19c: Allow users to create variables from selected sets when not using themes
- 81d2306bd: Provide ability to users to add nested levels to a token
- 4989732a7: You can now choose if you want variables and styles applied when you're updating your layers. This allows you to effectively make use of the plugin's theme switching even though you've created variables.
- a2f4479bd: Feature: You can now resize the left sidebar
- 75260aead: Added support for variables in typography styles
- 230842255: Fixed an issue with the plugins error boundary, error messages should now show up in the UI again
- bdddf04df: Typography tokens such as line heights, font sizes, paragrap spacing, paragraph indent and letter spacing now take number and dimension tokens as suggested tokens
- 483c52622: When you apply a token to a layer, and that token isnt connected to a variable, we will now try to apply the token's reference as a variable. This enables you to apply component tokens and have their semantic variable applied as long as it's a pure reference and that component token has no variable connected.
- cb230b001: Selecting something when typing { will now no longer insert a space after
- 0cb557937: Fixed an issue where variable references weren't using references from the current theme but from another theme that was using the same token names. If you are creating multiple collections with the same token structure, it's recommended to create them one by one to avoid reference clashes. For the default scenario of where different theme groups don't share the same tokens (recommended), you can create all themes at once.
- e83024a34: Options (use rem, convert numbers to dimensions) are now disabled by default for the Import variables dialog
- a66f76153: When editing a border token and switching from reference to input mode we now populate the contents.
- 467569b42: Fix: Token suggestions now ignore case, meaning you don't have to type Blue to find a token called blue
- 49cbdf397: Fixed an issue with 0px borders showing up as 0.001px in Figma's DevMode
- d4cd4de73: The internal 'id' property is now properly stored on the 'studio.tokens' key in the '$extensions' object of a token
- 166b487c3: After creating a new token set we now switch to this new set
- 83712ce40: Fixed an issue where cmd+clicking a token allowed you to edit even without edit rights
- 19a43d98a: Opacity tokens are now being created as number variables when exported to Figma
- 19242fdb5: Added regex support to bulk remap
- 870b0bc10: Allow users to create styles together when creating variables
- 8cfda9370: Adds support for binding variables to stroke weight and opacity
- 13b8a96da: Added BitBucket as a provider in Beta
- e25ddc391: Allow to create variables based on selected themes

## 1.38.9

### Patch Changes

- ff11c7c2: Support Supernova new app URL

## 1.38.8

### Patch Changes

- 70313100: Fixes an issue with the Mix color modifier ignoring colorspace options
- e2e85625: Allow numbers and dimensions to be used in x and y node properties
- 1424c9f8: Fix the renaming tokens in the other type breaks references
- c306ddf2: Feat/import variables
- 4f54a33d: Fixed an issue where stroke styles on node where not shown in Inspect.

## 1.38.7

### Patch Changes

- 3c9c1944: Inspect now also properly shows stroke variables that were applied
- 55c8c224: Add rotation property to number & dimension tokens
- b3b02db5: Fixes an issue that caused the plugin to not remove tokens when multiple layers were selected and you tried to remove tokens.
- d44d993b: Fix un-usual remapping renaming behaviour
- 30bf0e6b: Add horizontalPadding and verticalPadding as options for Spacing

## 1.38.6

### Patch Changes

- 77117e77: Fixes an issue with extension data changes that would mutate data
- e08fc62a: Revert "feat: ignore first part of token name for variables"
- 3c6b4615: Fixed an issue which shows number value in case a text which its value is 003e78 and 000000

## 1.38.5

### Minor Changes

- 28cd5d74: Allow skipping first part of token name when creating variables, similarly to how it has worked for styles

### Patch Changes

- caebd05d: Skip multi value tokens when creating variables
- e8ad7c48: Fixed an issue that caused some tokens to falsely appear as broken
- 4d63ce61: Reordered the typography composite token fields to have lineHeight follow fontSize
- c9e2a9b4: Fixed an issue that caused color modifiers values to be ignored when creating or updating variables

## 1.38.4

### Patch Changes

- 6015f46f: Fixed an issue with Update on change. It's now working again, but disabled for new users as intended.

## 1.38.3

### Patch Changes

- 23ff7080: Fixes an issue that causes a crash when interacting with a numeric token, such as duplicating

## 1.38.2

### Patch Changes

- 1e5beacb: We now carry over token descriptions when creating variables
- abf1cb0b: Fixed an issue that caused the active theme to be reset when you were editing it in Manage themes
- 20189a39: Changing a token group's name now lets you also rename attached styles and variables
- e5de5250: Reintroduces support for nested references for 1 level deep (use at your own risk, this affects performance). For example, you can use `{colors.{primary}.500}` but not `{colors.{brand.{primary}}}`.
- 02ac59b5: We now show token values in the inspect tab using tooltips to preview the value
- 572840bd: Fixed a bug where expired license keys could not be removed

## 1.38.1

### Patch Changes

- a4f87c0d: Fixes an issue with suggestions showing up in light theme
- c39ed48b: Fixes a bug that caused raw value documentation tokens to stop working
- c9aa3687: Fixes an issue where min width tokens would stop tokens from being applied if part of an instance
- 0247885c: Fixed a bug that caused themes to be unset after branch switch and reopen of plugin
- 6135aed7: Changes quick-edit shortcut on Windows to ctrl+click
- 76ae4b95: Fixed some of the onboarding links pointing to a 404

## 1.38.0

### Minor Changes

- cbfc5cd7: Added an 'id' field to internal token usage containing a unique id per token, which helps with trackined token updates and performance.

### Patch Changes

- cbfc5cd7: Changed default `Apply to` setting to `Selection`, this should not change any already stored `Apply to` setting
- cbfc5cd7: You can now "unset" dimension tokens by either removing their token on Inspect or on Tokens view.
- cbfc5cd7: Fixes slow performance of rearranging token sets in the left token set navigation
- cbfc5cd7: Fixed a bug where Inspect would become unresponsive if you had a shadow and a background blur applied on the same node
- cbfc5cd7: Fixes an issue where the token picker didn't show an active state when highlighted
- cbfc5cd7: We now no longer ignore invisible instance children from updating, as we're no longer relying on a Cache. This means you can start using `boolean` tokens in instances.
- cbfc5cd7: Improves performance of internal token resolution logic. This should especially be visible on token sets that have deep nesting of references.
- cbfc5cd7: Fixes a bug that caused nodes to not get updates when min/max width tokens were applied on instances, which caused any subsequent updates to this node to fail. We now ignore instances for min/max width tokens, as they are unsupported by Figma.
- cbfc5cd7: Fixed a bug that caused Composition token's scroll menu to behave weird when scrolling down
- cbfc5cd7: Fixes a bug that caused shadow tokens that were using array values to not get a value if they were redefined in another token set
- cbfc5cd7: Fixed issue that caused theme groups to not play nice with branches, where we'd previously disable the theme groups after branch switching
- cbfc5cd7: Fixed an issue that caused the plugin to crash when typing `[` in the search input.
- cbfc5cd7: Fixed an issue that caused Variable collections to be created twice

## 1.37.11

### Patch Changes

- f8066309: Fixes performance when it comes to applying tokens for users who had a large number of variables in their themes

## 1.37.10

### Patch Changes

- a493af82: Fixes an issue where when a theme has missing variables we'd not apply variables correctly anymore
- 51ebfea9: Fixes an issue where renaming a token or token group would cause `Apply to` to be changed
- 51ebfea9: Fixes an issue where the choice of `Rename styles` was not remembered per session
- 51ebfea9: Fixes an issue with token edit inputs being focused after a timeout

## 1.37.9

### Patch Changes

- b52519ef: Fixes a bug that caused token set order to be ignored when syncing with Supernova
- b5e7b88b: Improves performance of most operations by utilizing a new findAll function to faster traverse the tree of nodes.
- 00bf10e2: Adds support for 2 Supernova environments
- 4aa6e8bb: Changed behavior of editing, duplicating or creating tokens to no longer automatically apply changes. You now need to run `Apply to..` if you want tokens to be updated.
- 0f5ffa33: Cut down speed of `Apply to..` operations to around 40% of where we were before
- b3a0e5bc: - Improved performance of applying by removing unnecessary calls to check if we need to apply a variable.
  - Fixed an issue that caused local variables to be applied if they matched name of an applied token
- 03aa9d05: Slight change of colors as we've detached from Figma's internal tokens
- dd608a7f: Improved performance of the bulk remap function
- dd608a7f: Improves performance of attaching/creating variables for large token sets

## 1.37.8

### Patch Changes

- 9a9f6e26: Updated Second screen UI to work better on smaller sizes, moved language selector to Settings
- d7c42f97: Adds support for Figma's DevMode (thanks Thomas Deser)

## 1.37.7

### Patch Changes

- f8235f7b: Fixed a major performance issue that appeared after 1.37. Times to apply and update nodes should now be down to 10% of what it was before for some files.
- 4a2253d1: Adds support for minWidth, maxWidth, minHeight, maxHeight, counterAxisSpacing on Auto Layout frames and their direct children
  Adds support for 'AUTO' in Spacing tokens to indicate space between on Auto Layout frames

## 1.37.6

### Patch Changes

Bugs addressed:

- 7c6b0391: Fix: Changes frequency where we check for git updates in the background to once every 60 seconds
- 2c41a47f: Fix: Fixes sync tabs being displayed malformed
- fffdd673: Fix: Fixes Apply to document UI description

## 1.37.5

### Patch Changes

Bugs addressed:

- Fixed an issue where autocomplete was not working for Typography tokens
- Fixed an issue where the connection between a variable and token would get lost after pushing and pulling from ADO

## 1.37.4

### Patch Changes

Bugs addressed:

- Fixed two vulnerabilities in dependencies
- Fixed some translations missing from various screens
- Fixed an issue where dragging a theme in the Manage themes modal would cause themes to disappear in the theme dropdown
- Fixed an issue where dragging a theme would under some rare circumstances cause the file to freeze
- Fixed border tokens not working properly inside composition tokens

Improvements:

- Introduced an option to rename tokens in other sets when renaming a single token

## 1.37.3

### Patch Changes

- This release focused on addressing some bugs that was causing theme groups to disappear and other improvements

  Bugs addressed:

  - Fixed an issue where theme groups were not respected for ADO, JSONBin sync and local import
  - Fixed an issue where border color is applied as a style even when variables are present
  - Fixed an issue where color tokens with modifiers were being showing strange behavior on edit
  - Fixed an issue where dragging and dropping a theme from ‘No Group’ to a ‘Group’ hides the ungrouped themes
  - Fixed an issue where the plugin forgets credentials for Second Screen

  Improvements:

  - Introduced internationalisation support on the plugin for French, Dutch, Chinese, Hindi and Spanish
  - Introducing feature to send anonymised crash recordings (needs to be opted in) for better crash analytics

  Other features:

  - Open beta for Second Screen and Token Flow
