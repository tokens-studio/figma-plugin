---
"@tokens-studio/figma-plugin": patch
---

Tokens Studio projects you can view but not edit now open read-only in the plugin: token sets, tokens and themes can't be changed, and the plugin sends Tokens Studio no changes it would refuse. Opening a project whose sets of one folder aren't next to each other no longer sends the same refused reorder over and over. Reordering token sets in a large project now sends its changes a few at a time and stops at the first one that fails.
