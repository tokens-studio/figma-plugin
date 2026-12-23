---
"@tokens-studio/figma-plugin": patch
---

Stop an export of themes from a Tokens Studio project with an error when the values can't be loaded from Tokens Studio, instead of exporting variables with 0 or white and styles with wrong values. Switching the branch or project during an export stops it as well, so it can't change the variables, styles or links of the other branch.
