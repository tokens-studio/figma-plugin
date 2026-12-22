---
"@tokens-studio/figma-plugin": patch
---

Fix token edits not being saved while the apply button is set to "Apply to document". Edits made in the token dialog, such as variable scopes and "Hidden from publishing", were lost when the plugin was closed before applying. With JSONBin or generic versioned storage, each edit is now also sent to the remote storage right away, as it already was with the other apply settings.
