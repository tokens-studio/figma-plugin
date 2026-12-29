---
"@tokens-studio/figma-plugin": minor
---

After an export to Figma, a receipt shows which variables and styles it created, updated and removed. If the export only created or updated things, Undo puts Figma back as it was. Undo is off when the export removed variables or styles, because bringing them back would leave layers that used them unlinked.
