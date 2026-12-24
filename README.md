# Pendel

The [VitePress](https://vitepress.dev/) documentation site for the Shuttle projects, published at [pendel.co.za](https://pendel.co.za).

## Development

```bash
npm install
npm run docs:dev     # local dev server
npm run docs:build   # build into docs/.vitepress/dist
npm run docs:serve   # serve the build output
```

## Deployment

```bash
sh ./deploy.sh
```

`deploy.sh` builds the current documentation, builds the [snapshots](#snapshots) into the same output, and force-pushes the result to the `gh-pages` branch.

## Change log and versions

Pages always describe the latest version.  Changes between versions are recorded in [docs/changelog.md](docs/changelog.md): newest first, one entry per change, with the affected packages, the version they apply from, and a "Change | Upgrading" table for breaking changes.

There are two ways to keep older documentation reachable:

| Situation | Approach |
| --- | --- |
| A package is retired (e.g. `Shuttle.Pipelines`) | [Archive](#archived-packages) its pages within the current site. |
| A major restructuring of the documentation as a whole | Freeze the previous version as a [snapshot](#snapshots). |

### Archived packages

1. Move the package's pages to `docs/archive/` using `git mv`, so that the history is kept.
2. Add an `::: warning ARCHIVED` block below the page heading that gives the last version and the replacement.
3. Add the package to the table in `docs/archive/index.md` and to `docs/archive/sidebar.ts`.
4. Remove the package from the nav (`docs/.vitepress/config.mts`) and from its sidebar, and update any links to it.
5. Leave a stub at the old location that redirects to the archived page, so that external links (e.g. NuGet readme files) keep working:

   ```md
   ---
   search: false
   head:
     - - meta
       - http-equiv: refresh
         content: 0; url=/archive/shuttle-pipelines
   ---

   # Shuttle.Pipelines

   This page has moved to the [archive](/archive/shuttle-pipelines).
   ```

6. Add a change log entry that links to the archived page.

### Snapshots

A snapshot is a frozen build of the documentation as it was at a given commit, served from a sub-folder of the site, e.g. `https://pendel.co.za/2026.1/`.  Snapshots are defined by git tags only; nothing is copied into the repository and no separate repository is required.

| Tag | Commit | Served from |
| --- | --- | --- |
| `snapshot/2026.12` | `3443420` | `/2026.12/` |
| `snapshot/2026.1` | `ec415fb` | `/2026.1/` |
| `snapshot/pre-v21` | `9fad470` | `/pre-v21/` (shown as "v-previous") |

`build-snapshots.sh` (run by `deploy.sh` after the main build) does the following for every `snapshot/<name>` tag:

1. checks the tagged commit out into a temporary worktree (`.snapshots/<name>`, which is ignored);
2. runs `npm ci` and `vitepress build docs --base /<name>/ --outDir docs/.vitepress/dist/<name>`, so the tagged commit is built with its own dependencies and configuration, without any changes;
3. adds a "Documentation for version &lt;name&gt; — view the latest version" notice to every page, and makes links to other snapshots absolute, since they would otherwise be relative to this snapshot;
4. rewrites links to the former snapshot repositories (`https://shuttle.github.io/pendel-<name>/`) to `https://pendel.co.za/<name>/`;
5. removes the worktree.

#### Creating a snapshot

Before starting a major restructuring of the documentation:

1. Tag the last commit of the current version, and push the tag:

   ```bash
   git tag snapshot/2026.12 <commit>
   git push origin snapshot/2026.12
   ```

2. Optionally, check the build first without a tag, by passing `<name>=<ref>` pairs (after `npm run docs:build`):

   ```bash
   sh ./build-snapshots.sh 2026.12=<commit>
   npm run docs:serve   # then open http://localhost:4173/2026.12/
   ```

3. Add the snapshot to the `snapshots` list at the top of `docs/.vitepress/config.mts`.  The `target: "_self"` is required: a snapshot is a separate site, so the link must do a full page load rather than client-side routing.

   ```ts
   { text: "2026.12", link: "/2026.12/", target: "_self" },
   ```

   The snapshots are listed at the bottom of the version menu, after a divider, under "Previous versions".  Snapshots exist only in the build output, so the links give a 404 in the dev server (`npm run docs:dev`); use `npm run docs:serve` after `build-snapshots.sh` to try them.

4. Update the version menu's heading to the new version, add a change log entry, and deploy.

A snapshot is not changed afterwards.  To fix one, move the tag to a commit (e.g. on a branch created from the tag) that contains the fix: `git tag -f snapshot/<name> <commit>` and `git push -f origin snapshot/<name>`.

On Windows, run the scripts from Git Bash.  `build-snapshots.sh` sets `MSYS_NO_PATHCONV=1` for the build, since Git Bash would otherwise turn `--base /<name>/` into a file path.
