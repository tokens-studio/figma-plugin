---
"@tokens-studio/figma-plugin": minor
---

When you open the plugin in a file without tokens, the start screen now says what the file already has: variables, styles, or colors on layers of the current page that aren't linked to a variable or style. One button turns them into tokens. The plugin only reads the file. The search for colors runs in small steps in the background, so it never slows Figma down, and the usual start buttons keep working while it runs.
