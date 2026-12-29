---
"@tokens-studio/figma-plugin": patch
---

Color tokens that reference another color and use the alpha modifier now export as Figma variables that stay linked to that color, with the opacity applied, instead of a flat hex value. Adding a modifier to a color that was already exported as a plain reference now updates its variable, and the alpha modifier accepts percentages such as `50%`.
