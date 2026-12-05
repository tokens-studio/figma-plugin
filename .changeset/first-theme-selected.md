---
"@tokens-studio/figma-plugin": patch
---

Every theme group has an active theme. On load, the plugin keeps the themes last used in the file if they still exist, and gives every group without one its first theme, so a new collection starts with its first mode active. Deleting the active theme activates the first theme left in its group.
