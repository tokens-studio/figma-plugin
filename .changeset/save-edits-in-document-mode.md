---
"@tokens-studio/figma-plugin": patch
---

Fix token edits not being saved while the apply button is set to "Apply to document". Edits made in the token dialog, such as variable scopes and "Hidden from publishing", were lost when the plugin was closed before applying.
