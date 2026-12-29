# Creating a release

Merging the Version Packages PR starts a release. GitHub builds that exact commit after one
approval and stages it as a draft. The publisher tests the zip, publishes it in Figma (Figma has
no API for that), then publishes the draft.

## How it works

1. **Every PR users would notice adds a changeset** (`yarn changeset`, "patch", one or two
   sentences for plugin users). The `Changeset check` job fails a PR that changes shipped
   files (`src/` outside tests and stories, `manifest.json`, the plugin's `webpack.config.js`
   and `dependencies`) without one. If users won't notice the change, add the `no-changeset` label instead.
   The check also fails a changeset it can't read, such as a misspelled package name.
2. **The Version Packages PR is kept up to date.** On every push to `main`, the Release workflow
   opens or updates it with the pending changesets: the version bump and the new
   `CHANGELOG.md` entry. **Someone reviews that PR before it is merged**: the version and the
   notes become the release notes. Nothing in the workflow enforces this review. Without the
   release App (see Setup) CI doesn't run on that PR either, so the review is the only check.
3. **Only the merge of that PR is a release.** For every push, the `candidate` job
   (`scripts/release-candidate.mjs`) checks that the commit changes the version, belongs to a
   merged PR from `changeset-release/main`, has a CHANGELOG entry and has no tag or release yet.
   Any other push releases nothing, even when the version has no tag. After a version merge,
   later merges keep the same version with different code, so a missing tag proves nothing.
4. **Akshay or Jan approves the run** in the `production` environment.
5. **The job builds that commit**, from a clean checkout:
   - runs the tests, and checks the candidate again, because approval may have waited,
   - builds with the production env file and uploads source maps to Sentry,
   - checks the zip (`scripts/verify-bundle.mjs`): our plugin id, non-empty `code.js` and
     `index.html`, the right version, and no source maps, env files or other files,
   - keeps `tokens-studio-for-figma-<version>.zip` with `SHA256SUMS` and the notes as a
     **workflow artifact for 90 days**,
   - tags the commit `v<version>` and creates a **draft** GitHub Release with `SHA256SUMS` and
     `figma-release-notes.txt`. The zip is never attached: the repository is public and the
     bundle carries compiled keys.

   The approval comes before the build, so it authorizes building the candidate, not shipping it.
6. **The publisher tests and publishes.** The run summary lists the steps:
   1. Download the zip and `SHA256SUMS` from the run into a new folder
      (`gh run download <run id> -n tokens-studio-for-figma-<version>`, or Artifacts on the run's
      page) and run `shasum -a 256 -c SHA256SUMS`.
   2. Unzip it. In Figma desktop, import `packages/tokens-studio-for-figma/manifest.json` from it.
   3. In a scratch file, check that the footer shows the new version. Create a color token,
      apply it, reopen the plugin and check that the fill and the token are still there.
      Try the riskiest change in the notes.
   4. **Record the ship decision.** Edit the draft and fill in the "Release check" at its top:
      who tested, that `SHA256SUMS` passed on the tested zip and that it's OK to publish.
      Publishing the draft keeps that as the record.
   5. Publish from the same folder: Plugins → Development → Manage plugins in development →
      Tokens Studio → Publish a new release. Paste `figma-release-notes.txt`.
   6. Check that the public plugin shows the new version.
7. **Publish the draft GitHub Release.** That runs `sentry-release.yml`, which finalizes the
   Sentry release `figma-tokens@<version>` and records the deploy `plugin@<version>`. It needs
   no approval: only people with push access can publish a release. Check that the deploy shows
   up in Sentry. Until then, neither GitHub nor Sentry announces the version.
8. **Tell the team and watch.** The publisher posts in #proj-figma-plugin when the draft is
   ready to test and when the version is live in Figma, then checks Sentry for new errors in
   `figma-tokens@<version>` over the next day.

The `figma-release` skill (`.agents/skills/figma-release/`) walks an agent through the same
steps and can test the zip in Figma with design-bridge.

Tags are `v<version>` from 2.14.1 on. Earlier releases, up to 2.14.0, are tagged without the
`v` (`2.14.0`) and have no zip attached. The repository also has non-release tags such as
`beta`. To find the last release, match version tags only:

```bash
last=$(git tag | grep -E '^v?[0-9]+\.[0-9]+\.[0-9]+$' | awk '{v=$0; sub(/^v/,"",v); print v" "$0}' \
  | sort -t. -k1,1n -k2,2n -k3,3n | tail -1 | cut -d' ' -f2)
```

`sentry-release.yml` accepts both tag forms and ignores other tags.

## When something fails

- **Tests fail, or the approval expires.** For a flaky failure, run the workflow again with
  the same commit (below). If code has to change, fix it in a normal PR. Its changeset goes into
  the next Version Packages PR, which becomes a new version. Never release a later commit under
  this version.
- **The tag exists but the draft is missing** (the upload failed). Run the workflow again with
  the same commit. It reuses a `v<version>` tag that points at that commit, and stops if the tag
  points anywhere else.
- **The Figma check fails.** Leave the draft as it is, or delete it. Ship the fix as the next
  version.
- **A draft exists and you want to build again.** Delete the draft first. The workflow does
  nothing while a release or draft exists for the version.
- **Users report a regression.** Ship a corrective patch. To roll back instead, check that the
  previous version can read files saved by the new one, then publish the previous version's
  zip in Figma as a new update. Never move a tag. The previous zip is the artifact of the
  Release run that built it (Actions → Release, filter by the tag's commit), kept for 90 days.
  Releases up to 2.14.0 were built by hand and have no kept zip: rebuild them from the tag.

## Running it by hand

Actions → Release → Run workflow.

- **Dry run** (the default) builds a commit, the branch head if you give none, checks the zip
  and attaches it to the run. No tag, no release, nothing sent to Sentry.
- **A real run** needs the full commit id of a Version Packages merge, and goes through the
  same checks and approval as an automatic run.

## Setup in GitHub

These live in the repository settings, not in code:

- **Environment `production`**: required reviewers Akshay Gupta and Jan Six, either one, with
  "Prevent self-review" on so the person who merged the version PR doesn't approve its release,
  and deployments limited to `main`. Its secrets are used by the release build.
- **Secret `SENTRY_AUTH_TOKEN`** at repository level, so `sentry-release.yml` can record the
  deploy without an environment.
- **Release App**: a GitHub App with Contents and Pull requests write on this repository. Set its
  id in the variable `RELEASE_APP_ID` and its key in the secret `RELEASE_APP_PRIVATE_KEY`. The
  Version Packages PR then comes from the App and the normal PR checks run on it. Without the
  App, the workflow falls back to `GITHUB_TOKEN`, and CI doesn't run on that PR; a person's
  review is then the only check, which is the accepted fallback.
- **Label `no-changeset`**: create it once (Issues → Labels).
- **Branch protection on `main`**: add `Changeset check` to the required checks once it has run
  in advisory mode on a few PRs.

## Before the first automated release

A dry run builds and checks a zip and shows that the approval works, but it skips the release
decision, the tag, the draft and Sentry. Check these once:

- The `production` environment has Akshay and Jan as reviewers, Prevent self-review on, and
  deployments limited to `main`. Prevent self-review blocks the person who triggered the run.
- A dry run produces a zip that loads in Figma, and creates no tag, no release and no Sentry
  deploy.
- After the merge, a push to `main` updates the Version Packages PR and releases nothing.
- The release App is set up, or it's accepted that CI doesn't run on the Version Packages PR.
- The changeset check behaves as intended, `no-changeset` label included, before it's required.
- actionlint is green.
- On the first real Version Packages merge, someone watches the whole run: approval, zip against
  `SHA256SUMS` and the commit, the Figma test, the Release check, the Figma publish, the draft
  publish, and the Sentry deploy appearing only then.

## Building locally

You need the `.env.production` values (see `.env.production.example`) and, to upload source
maps, `SENTRY_AUTH_TOKEN`. Run `yarn build` and `yarn bundle` (the bundle is written to
`dist/bundle.zip` and fails when the build is missing), then
`node scripts/verify-bundle.mjs dist/bundle.zip --version <version>`.
`node scripts/release-notes.mjs <version>` writes the notes to `dist/`.

## Tests

`yarn test:scripts` runs the release tests; the `Tests` job in CI runs them on every PR.

- `release-candidate.test.mjs` runs the candidate check against a throwaway git repository
  with a local origin and a fake `gh`: the version merge releases, a later merge with the same
  untagged version doesn't, a hand-made bump or a commit off `main` stops the run, a tag on the
  same commit resumes and a tag elsewhere stops it, an existing draft blocks a second one.
- `bundle.test.mjs` runs `bundle.ts` on a missing, an empty and a complete build.
- `verify-bundle.test.mjs` feeds the zip check wrong ids, versions, empty files, source maps
  and env files.
- `workflows.test.mjs` reads the workflow files and fails if an edit breaks a guarantee: the
  build uses the candidate commit, writes only after the tests and the second check, creates
  drafts only without the zip, keeps the zip 90 days, sends Sentry nothing on a dry run, records
  the deploy for both tag forms without a second approval, and every workflow uses Node 22 and
  checkout and setup-node v4 or newer.
- `release-scripts.test.mjs` covers the notes, the publisher check and the changeset check.
- The `Workflow lint` job runs actionlint on PRs that change a workflow.

The tests can't cover GitHub itself: environment approvals, Prevent self-review, the release
App and the real API. Check those with a dry run and on the first supervised release.

## Sentry variables

The build uploads source maps when these are set:

- `SENTRY_ORG` - our Sentry organization
- `SENTRY_PROJECT` - the Sentry project id
- `SENTRY_AUTH_TOKEN` - the auth token for Sentry
- `SENTRY_DSN` - the DSN to use
- `SENTRY_SAMPLING` - the share of errors to sample
- `SENTRY_PROFILE_SAMPLING` - the share of sessions to profile
- `SENTRY_REPLAY_SAMPLING` - the share of sessions to replay
