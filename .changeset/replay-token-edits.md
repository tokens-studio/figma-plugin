---
"@tokens-studio/figma-plugin": patch
---

You can now redo token edits after undoing them. Undoing a rename also restores references in other token sets. Git pushes stop when a detected remote change would be overwritten, and canceling startup prevents a late pull from reopening the Tokens tab.

Projects mixing Legacy and DTCG sets keep each file's format until you choose to convert the project. Edits made during a Git push stay in the editor.

Variable cleanup now checks every mode in a collection and skips partially exported collections and extension parents. If Figma rejects a motion variable replacement, the original stays in place.

Text styles with numeric line heights now apply their other typography settings correctly.

Preview style and variable destinations and potential cleanup before export, see which tokens depend on a token before deleting it, and retry a failed startup step. Local JSON edits, token imports, groups, sets and themes now participate in undo and redo. Repeated saves of unchanged compressed documents no longer update the file timestamp.
