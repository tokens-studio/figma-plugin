---
"@tokens-studio/figma-plugin": patch
---

Fix tokens stored in the Figma file not being saved, or missing after reopening the plugin, once the token data gets close to Figma's 100 kB limit per entry. Files that open without tokens because of this show their last saved tokens again, as long as the file still holds that save. The size shown in the footer now matches what Figma stores.
