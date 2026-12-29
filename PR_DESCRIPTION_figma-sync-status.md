> **Base branch:** `akshay/export-to-code` (slice 1). Retarget to `main` once slice 1 merges.

Closes #0000

## Why

After an export to Figma, you can't tell whether Figma still matches your tokens. You have to remember what you changed, or export again to be safe. This is slice 2 of the split of #4054.

## What

- **Footer status:** after an export, the footer says **"In sync"**, **"4 changes not in Figma"** or **"Export settings changed"**. There is no status before a file's first export, and none on the start screen.
- **Click to export:** clicking the status opens the Tokens tab and the export dialog. The dialog starts on the tab the last export used, lists the changes first (added, changed, removed, with old and new values and colour swatches) and the button says **"Export 4 changes"**.
- **What it compares:** the tokens against a record of the last export. It never reads the Figma file, so it stays fast in large files. It only looks at the sets and token types an export writes, and it notices changed export settings and themes. The comparison waits until typing pauses (400 ms) and runs in one place; the footer, the list and the button all read its result.
- **The record:** saved in the file's shared plugin data (`tokens/lastExport`, compressed, split into chunks when it gets large), so everyone who opens the file sees the same status.

### Review points from #4054 handled here

- **No personal data in the file:** the record holds no names or user ids; `exportedBy` is gone.
- **A good export never reports an error:** if saving the record fails, the error is logged and the export still succeeds. If the export itself fails, nothing is recorded.
- **Copy:** every string uses a `t()` key, with plurals (English only, like slice 1). There's a changeset.

### Not in this PR

The receipt and Undo (slice 3), the file scan (slice 4) and People in this file (slice 5). `useFigmaWriteStore` only has the parts this slice needs; slice 3 adds the rest.

## Testing

1. Open a file with tokens and export them with **Styles and Variables → Export**. The footer shows **"In sync"**.
2. Change a token's value. Within half a second the footer shows **"1 change not in Figma"**.
3. Switch to the Inspect tab and click the status. The plugin switches to Tokens, the export dialog opens with the change listed and the button says **"Export 1 change"**.
4. Export. The footer goes back to **"In sync"**.
5. Change a token in a set the last export didn't use. The status stays **"In sync"**.
6. Change an export option, such as the base font size. The footer shows **"Export settings changed"**.
7. Close and reopen the plugin. The status is still right.
8. In a file that has never been exported, there's no status.

Automated: `exportRecord.test.ts`, `tokenFingerprint.test.ts`, `FigmaSyncStatus.test.tsx` and `useRunExport.test.tsx`, which covers saving the record with no name, a save that fails and an export that fails. The full suite passes (357 suites, 2,493 tests).

## Notes

- Not yet tried in a real Figma file. The steps above haven't been run by hand.
- A second person's export shows up after the plugin is reopened, not live.
- Exports from anywhere other than the export dialog don't update the record, so the status can say changes are pending when they aren't. That's the same as #4054.
- Comparing 20,000 tokens takes about 50 ms locally (a test checks it stays under 1 s).
