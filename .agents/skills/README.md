# Agent skills

Every skill in this repository is a folder here with a `SKILL.md`, in the
[Agent Skills](https://agentskills.io) format. `.claude/skills`,
`.github/skills` and `.cursor/skills` are symlinks to this folder, so Claude
Code, GitHub Copilot, Cursor and Codex all read the same skills. Add and edit
skills here. Never turn one of the symlinks back into a real folder.

On Windows, check out with symlinks on (`git config core.symlinks true`, which
needs Developer Mode); otherwise the symlinks arrive as small text files.

Add a skill only for a repeatable job that agents get wrong without it, and
delete one nobody uses.

## Front matter

Every `SKILL.md` starts with `name` (the folder's name), `description` (what
it does and when to use it; agents pick a skill by this line) and a `metadata`
block that says who wrote it and when someone last checked it still holds:

```yaml
---
name: design-bridge
description: Run and test this plugin's build in a real Figma file with design-bridge. Use whenever …
metadata:
  author: Jan Six
  created: "2026-12-05"
  reviewed: "2026-12-21"
---
```

Update `reviewed` whenever you check a skill against the current code, even
if nothing changed.

## Skills

| Skill | What it does |
|---|---|
| [design-bridge](design-bridge/SKILL.md) | Run and test a build of the plugin in a real Figma file |
| [figma-release](figma-release/SKILL.md) | Release a new version of the plugin, from the Version Packages merge to Figma |
