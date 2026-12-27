# Token engine and plugin adapters

The plugin keeps the existing Rematch store and Figma message types. The token engine runs without either runtime. It can also be used by a transform script or a test in Node.

## Reading, resolving and writing

```ts
import { TokenEngine, readDocument, writeDocument } from '@/core';
import { TokenSetStatus } from '@/constants/TokenSetStatus';

const document = readDocument({
  base: {
    unit: { $type: 'sizing', $value: '4' },
    large: { $type: 'sizing', $value: '{unit} * 2' },
  },
});

const session = new TokenEngine();
const context = { usedSets: { base: TokenSetStatus.ENABLED } };
const resolved = session.resolve(document.sets, context);
const dependents = session.affectedBy(['unit']);
const output = writeDocument(document);
```

The raw document owns token order, set names, aliases, metadata and source formats. Each set contains an ordered list. A token's name is its path within that set. Resolution merges sets according to the theme and active set. It returns a separate view with resolved values and the original expressions. Save the raw document so an alias such as `{unit} * 2` remains editable.

Use one engine per consumer. Resolving a new snapshot still visits all merged tokens to detect changes. The engine reuses cached calculations outside the changed names and their dependents. It records missing lookups so adding a previously absent token updates its aliases. Studio's resolved values are applied to the result after local evaluation. They never enter the dependency cache.

The document writer uses each set's detected format unless the caller specifies one. The editor and Git push paths can select a single output format for the project. Array inputs have no format markers. The standalone writer defaults those to DTCG. Older callers can still use the format store and the utility imports.

## Identity and diagnostics

```ts
import { TokenDocumentStore } from '@/core';

const store = new TokenDocumentStore({ tokens: document.sets, formats: document.formats, groups: document.groups, themes: [] });
const unit = store.get('base', 'unit')!;
const { results, affectedBy, unreferenced } = store.inspect(context, session);
const dependencies = results.get(unit.id)?.dependencies;
const impact = affectedBy(unit.id);
const renamed = store.rename(unit.id, ['sizes', 'unit']);
const saved = renamed.write();
```

The canonical view indexes the existing ordered source rows. It scopes persisted IDs to a set, and assigns in-memory identities to rows without IDs. These follow a rename through the immutable store. No synthetic ID is written to the source file. Duplicate paths remain readable, and an ambiguous rename by ID is rejected. Missing targets, cycles and unresolved values have separate diagnostics. A token with no incoming references can still be in use on a Figma layer.

The application and headless store use the same commands. A rename rewrites paths, alias expressions, modifier inputs, group fields and Figma links in one transition. The editor warms a per-store query during startup. The resolution graph lives outside persisted and UI state.

## Editing and persistence

- Commands in `src/core/commands` change raw token lists. The app supplies IDs and handles remote effects. History retains up to 100 operations. Structural edits such as JSON replacements, imports and set ordering record the changed document fields. Row edits record individual changes and any changed metadata. A changed row that no longer matches the expected input invalidates the replay. Replacing a document clears history.
- Studio creates can receive a new ID after further edits. The history adapter updates matching entries back to the creation boundary. Operations without a corresponding Studio write clear history to avoid deleting an original remote token during undo.
- Local values and themes use the existing compressed JSON payloads and still read legacy JSON. A save repairs legacy uncompressed data. Once compressed, a local no-op skips writes including the timestamp. The optional `tokens/groups` key holds group metadata, empty groups and the file formats of mixed Legacy and DTCG projects. Older versions can read the values and themes but do not update this additional key. Explicit format conversion clears the per-set choices.
- Git checks the accepted revision before same-branch writes when a base is available. If the revision changed, is unavailable or a pull was declined, the plugin compares the last accepted snapshot, local data and current remote files. Remote-only and conflicting changes stop the write. Group edits and format conversions are included in incremental writes. Completing a push advances the baseline and leaves edits made during the push in the editor. Providers can still change between verification and the write. Switching to another branch bypasses this check.

Git, Generic Versioned Storage and JSONBin use the same compare, write and confirm sequence. The timestamp providers retain their respective rules on equal revisions. Studio keeps its ordered optimistic writes. Its structural edits clear history when there is no corresponding safe remote inverse.

## Planning Figma work

`src/core/properties` defines supported property groups and application order. The functions in `src/figma` let tests inspect node operations and style or variable destinations before the Figma writers run. These plans describe identity and routing. A matched destination can still need value, alias, or metadata updates. The export dialog's Preview action reads the current document and counts new, renamed, matched and skipped destinations. It flags shared style paths and estimates which styles and variables are eligible for cleanup. The writer preserves the union of style IDs across themes and skips cleanup when a theme mapping is incomplete. It does not create probe variables or collections. Counts are advisory. A Studio export can fetch per-theme values, and Figma can change after the preview. The final writer checks value changes, motion support, alias linking and deletion eligibility. The metadata planner compares descriptions, scopes, publishing flags and code syntax separately.

Numeric overrides share field descriptors between the context menu, node capability checks, binding, transformation and clearing. Shorthand and complex editors keep specialized code. Zod validation reads proposed editor values without replacing the original payload.

The variable export reuses per-theme results from the progress scan, retaining up to 20,000 resolved tokens per export. Cleanup runs once per collection after mode writes. It requires a complete mapping and all modes, and skips parents of extended collections. Motion type migrations stage the new variable with all mode values and metadata before removing the old one. Figma assigns a new ID to a successful replacement.

## Runtime and startup

The host acknowledges the initial full update. On compatible hosts, subsequent edits with the same set order and sizes can send indexed replacements for raw and resolved rows. The host checks the base ID before writing, reconstructs the compressed cache data, and requests a full snapshot on mismatch. Older hosts continue receiving full updates. Both sides queue document operations. An explicit Apply always visits the full scope. For automatic edits with stable settings and theme context, changed aliases and new or rebound nodes are included in the update. Style and mode swaps use the full scope.

Startup restores settings and session, checks licensing and storage, handles local recovery or remote reads, then resolves the editor view. A failed step can be retried without replaying successful steps. Startup steps use a cancellation signal. Canceling a request removes its listener and any pending browser preview send. A cancellation cannot roll back work a provider or the Figma sandbox already performed. The theme-info read has a 30-second timeout, preview has a 60-second timeout and document updates have a three-minute timeout. Mutating messages do not retry automatically.

## Verification

Run the following from `packages/tokens-studio-for-figma`.

```sh
yarn jest --coverage=false --maxWorkers=3
yarn tsc -p tsconfig.build.json --noEmit
node -r ts-node/register/transpile-only -r tsconfig-paths/register benchmark/tokenEngine.ts
```

The compatibility snapshots were captured before extraction. Investigate differences before accepting any snapshot updates. The benchmark checks a 10,000-token DTCG round trip and compares seven incremental edits with fresh evaluation. It excludes Figma writes, network time and React rendering. Timing is informational.

For a release, also exercise a scratch Figma file with legacy and DTCG sets, existing styles, inherited variables, and a remote branch with a competing edit. Use the repository's design-bridge instructions for that check.
