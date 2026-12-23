---
"@tokens-studio/figma-plugin": patch
---

Tokens take less space in the Figma document. The plugin no longer adds a random id to every token (`$extensions['studio.tokens'].id`), and removes it from tokens that still have one, in the document and in JSON you load, edit or push. Saving the JSON view no longer marks every token in the set as changed.
