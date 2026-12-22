---
"@tokens-studio/figma-plugin": patch
---

Every theme group has an active theme. On load, the plugin keeps the themes last used in the file if they still exist, gives every group without one its first theme, and saves that choice to the file. A new collection starts with its first mode active. Deleting the active theme activates the first theme left in its group and turns off the deleted theme's sets. Sets switched on by hand with no theme active are kept when the plugin is reopened or pulls. A collection set to "None" in Simple view stays empty until the plugin is reopened.
