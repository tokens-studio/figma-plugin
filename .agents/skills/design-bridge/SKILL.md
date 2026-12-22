---
name: design-bridge
description: Run and test this plugin's build in a real Figma file with design-bridge. Covers build, scratch draft, `plugin run`, driving the plugin UI and verifying the document. Use whenever a change needs checking in Figma, a PR needs proof from Figma, or someone asks how to open the plugin in Figma.
metadata:
  author: Jan Six
  created: "2026-12-05"
  reviewed: "2026-12-21"
---

# design-bridge: run this plugin in Figma

design-bridge is a Rust CLI from the private `tokens-studio/design-bridge` repo.
In browser developer mode it starts its own Chrome window with figma.com and
gives you the full Plugin API from the shell. `plugin run` loads our built
`dist/` into a file without importing the plugin, and `plugin ui` reads and
clicks its React UI.

It replaces `tools/figma-bridge/`. That tool patched and re-signed a copy of
Figma.app, which stopped working with Figma 126.9 (the app strips
`--remote-debugging-port` and checks the asar hash).

**`design-bridge brief` is the contract.** Run it once per session, and run
`design-bridge brief --section plugin` before driving the plugin. It lists every
verb, flag, JSON envelope and exit code. This skill covers only what is specific
to this repo.

## Where it runs

Release targets: macOS arm64 and x86_64, Linux x86_64 and arm64 (gnu and musl),
and Windows x86_64 (untested). Browser mode also needs Google Chrome and a
desktop session, because you sign in to Figma once in a visible window.

On a machine without Chrome or a display (a headless Linux dev box, a cloud
sandbox), you can't run the plugin in Figma. Say so, finish the code and tests
there, and ask the user to run the recipe below on their Mac. Ask for that run,
not for an SSH tunnel to the old `tools/figma-bridge`.

## Install

Check first: `design-bridge --version`. You need **v0.1.0-alpha.30 or newer**,
the first release with `plugin run`, `plugin ui` and `new --scratch`.

The binary comes from the GitHub releases of `tokens-studio/design-bridge`, so
you need read access to that private repo: `gh` signed in as a member is
enough. Without `gh`, use a fine-grained token with only **Contents: read** on
that repo. If you lack access, ask the user; don't look for workarounds.

```bash
tag=$(gh release list -R tokens-studio/design-bridge -L 1 --json tagName -q '.[0].tagName')
case "$(uname -s)/$(uname -m)" in
  Darwin/arm64) target=aarch64-apple-darwin ;;
  Darwin/x86_64) target=x86_64-apple-darwin ;;
  Linux/x86_64) target=x86_64-unknown-linux-gnu ;;
  Linux/aarch64) target=aarch64-unknown-linux-gnu ;;
esac
dir=$(mktemp -d)
gh release download "$tag" -R tokens-studio/design-bridge --dir "$dir" \
  -p "design-bridge-$target.tar.xz" -p "design-bridge-$target.tar.xz.sha256"
(cd "$dir" && shasum -a 256 -c "design-bridge-$target.tar.xz.sha256")
tar -xJf "$dir/design-bridge-$target.tar.xz" -C "$dir" --strip-components=1
mkdir -p ~/.local/bin
cp "$dir/design-bridge" ~/.local/bin/.design-bridge.new
chmod 755 ~/.local/bin/.design-bridge.new
mv -f ~/.local/bin/.design-bridge.new ~/.local/bin/design-bridge   # new inode: safe while the daemon runs
xattr -d com.apple.quarantine ~/.local/bin/design-bridge 2>/dev/null || true
design-bridge --version && rm -rf "$dir"
```

Stop if the checksum line doesn't say `OK`. Put `~/.local/bin` on `PATH`.
Configuration lives in `~/.design-bridge`.

## Set up once per machine

```bash
design-bridge status        # mode "browser", logged_in true, developerMode true → skip setup
design-bridge setup --mode browser --accept-developer-terms
```

Setup opens a dedicated Chrome window. Ask the user to sign in to Figma there;
the session persists, so this happens once. `design-bridge login` repeats the
sign-in if it expires.

`--accept-developer-terms` records that the user accepts Figma's terms for
driving Figma outside the plugin sandbox, which allow it only to develop, test
and support an integration. Developing this plugin is that use. Run setup
yourself only when the user asked you to test in Figma; otherwise ask them
first. The daemon and its Chrome window are shared with other sessions on the
machine: leave them running when you finish (no `shutdown`).

## The loop: build → scratch draft → plugin run → drive UI → verify

1. **Build** the checkout you're testing:

   ```bash
   cd packages/tokens-studio-for-figma && yarn build:dev
   ```

   `Failed to load .env.` is normal in a fresh worktree; the build then talks to
   production Studio (`src/constants/TokensStudio.ts`). Set
   `TOKENS_STUDIO_APP_URL` in `.env` or the environment to build against
   another Studio. A worktree with the same `yarn.lock` as another checkout can
   symlink that checkout's root and package `node_modules` instead of
   installing.

2. **Make a scratch draft** and keep its key:

   ```bash
   design-bridge new --scratch      # → {"key":"<KEY>","scratch":true,...}
   ```

   Test in a scratch draft or in the file the user gave you. Other open tabs
   (`design-bridge files`) are not yours to touch.

3. **Run the build** from the repo root:

   ```bash
   design-bridge plugin run --file <KEY> --manifest packages/tokens-studio-for-figma/manifest.json
   ```

   It uploads the `dist/` files the manifest names (about 45 MB, a few
   seconds). It doesn't watch files: after every code change, rebuild and run
   again. A new run closes the previous run's UI.

4. **Wait for the UI.** The first read shows `Loading, please wait`. Poll
   `design-bridge plugin ui text --file <KEY>` every few seconds until it's
   gone. A fresh run shows the onboarding modal (`Welcome!` … `Next`).

5. **Drive the UI** with `plugin ui click --file <KEY> --text "<label>" [--role button]`,
   `plugin ui text [SELECTOR]`, and `plugin ui eval` for reads the text can't
   give you. Read the result after each click.

6. **Verify the document** with `design-bridge eval --file <KEY>` (Plugin API
   reads), `check`, and `screenshot`. `screenshot --viewport --file <KEY> --out ui.png`
   captures the tab including the plugin window. Open every image before you
   use it as proof. Use `net record` and `net report` to count the plugin's
   requests (for example Studio writes).

7. **Clean up:** `design-bridge close --file <KEY>` closes the tab.
   `design-bridge new --list-scratch` lists drafts; deleting them is done in
   Figma by hand.

## clientStorage starts empty on every run

Inside `plugin run`, `figma.clientStorage` lives in memory. It never touches the
real plugin storage, and it resets on every run. So every run is a first launch:
onboarding modal, no sign-in, no license, no sync providers. Seed what the test
needs with `--storage seed.json`, a JSON object of key to value:

```json
{ "lastOpened": 1764900000000 }
```

`lastOpened` set to anything but 0 skips the onboarding modal. The other keys
the plugin reads are the `FigmaStorageType.CLIENT_STORAGE` properties in
`src/figmaStorage/*Property.ts` (`licenseKey`, `apiProviders`, `auth`,
`uiSettings`, …). design-bridge redacts seeded values from its output, but keep
seed files with real credentials out of the repo and out of PRs.

## Guardrails

- **Checkpoint before mutations:** `design-bridge eval --file <KEY> --checkpoint '<title>' '<js>'`
  or `--checkpoint` on `variables`/`styles apply`. A scratch draft needs no
  checkpoint; a file the user gave you always does.
- **Touch only files you were given or created.** Listing open files with
  `files` doesn't make them yours to edit.
- **Leave Figma.app as installed.** Use browser mode on Figma 126.9 and newer;
  never patch, copy or re-sign the app.
- **Prove it's your build.** `plugin run` uploads whatever is in `dist/`. When
  the UI looks like old code, check that `dist/code.js` is newer than your last
  edit, and rebuild.
