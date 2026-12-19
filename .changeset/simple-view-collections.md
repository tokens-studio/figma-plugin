---
"@tokens-studio/figma-plugin": minor
---

Tokens Studio projects in Simple view: Manage themes now shows collections and modes. You can add, rename and delete them, reorder modes, pick the default mode and copy values between modes. The token set tree offers "Add collection" and "Add mode" instead of "New set", and renaming a set renames its mode or collection. A variable import fills the collections and modes the project already has, one collection at a time, and says which collection needs its default mode imported too. When Tokens Studio refuses a change, the plugin explains why in its own words and reloads the project.

Variable imports also change for other projects:
- Tokens Studio projects: Import all and Update all now save changed values to Tokens Studio, one token at a time. An imported theme that already exists keeps its Tokens Studio id and style references, so updating it no longer fails.
- Every sync provider and local tokens: a set that a theme selects from another mode (as a source, say) is no longer read as the old name of a renamed mode, so Import all no longer deletes it.
- Every sync provider and local tokens: reordering sets keeps a set that was added after the reorder started, rather than dropping it.
