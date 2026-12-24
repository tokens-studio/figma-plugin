---
name: figma-release
description: Release a new version of the Tokens Studio Figma plugin - see what the next release contains, check merged PRs for missing changesets, follow the Release workflow from the Version Packages merge to its draft GitHub Release, test the zip in Figma with design-bridge, and hand over publishing in Figma and on GitHub. Use when asked to "release the plugin", "cut a release", "what's in the next release", "publish 2.x.y", or why a release run failed.
metadata:
  author: Akshay Gupta
  created: "2026-12-23"
  reviewed: "2026-12-24"
---

# Release the Figma plugin

The release runs in `.github/workflows/release.yml`; the process and the recovery steps are in
`developer-knowledgebase/creating-a-release.md`. Read that first. You can do everything up to
the approval. **Merging the Version Packages PR, approving the `production` environment,
publishing in Figma and publishing the draft GitHub Release are the human's.** Ask before each
one and never do them on your own.

## 1. See what the next release contains

```bash
git fetch origin main --tags
gh pr list --head changeset-release/main --json number,title,url
gh pr view <number> --json body -q .body
```

The Version Packages PR body is the CHANGELOG entry. No PR means no pending changesets:
nothing to release.

## 2. Check for missing changesets

The `Changeset check` job catches most of them, but a `no-changeset` label can be wrong.
List what merged since the last release:

```bash
last=$(git tag --sort=-creatordate | head -1)
git log --first-parent --format='%h %s' "$last"..origin/main -- packages/tokens-studio-for-figma/src
```

For every PR a user would notice that has no entry in the Version Packages PR, write a
changeset on a branch and open a PR for it (AGENTS.md: changesets are written for plugin
users). Don't edit the Version Packages PR by hand; the workflow rewrites it.

## 3. Hand over the merge and the approval

Tell the user the version and the entries, and ask them to merge the Version Packages PR.
The merge starts a Release run whose `candidate` job names the commit, then waits for Akshay
or Jan to approve:

```bash
gh run list --workflow release.yml --branch main -L 3
gh run watch <run-id>
```

Read a failure with `gh run view <run-id> --log-failed`. `candidate` fails when the commit
isn't a Version Packages merge, or its tag points elsewhere; `release` fails on the tests, the
second candidate check, the build or the bundle check. Recovery is in the release doc: always
the same commit, never a later one.

## 4. Test the zip in Figma

Once the draft `v<version>` exists, test exactly what users will get:

```bash
dir=$(mktemp -d)
gh release download "v<version>" --dir "$dir"
(cd "$dir" && shasum -a 256 -c SHA256SUMS && unzip -q "tokens-studio-for-figma-<version>.zip")
```

Then follow the design-bridge skill (`.agents/skills/design-bridge/SKILL.md`) from step 2,
with `--manifest "$dir/packages/tokens-studio-for-figma/manifest.json"`. Check that the UI
loads at the new version, create and apply a color token, and reopen the plugin. design-bridge
is optional; the publisher's own check in Figma desktop is not.

## 5. Hand over the publish

Give the user the folder, `figma-release-notes.txt` and the steps from the run summary: publish
in Figma from that folder, check that the public plugin shows the new version, then publish the
draft GitHub Release. That records the deploy in Sentry after approval.
