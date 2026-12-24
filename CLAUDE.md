# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Pendel is the VitePress documentation site for the Shuttle projects (pendel.co.za).  See [README.md](README.md) for
the full archive and snapshot procedures; the rules below are what must be followed when changing the documentation.

## Commands

- `npm run docs:dev` / `npm run docs:build` / `npm run docs:serve` (run `docs:build` to check for dead links).
- `sh ./deploy.sh` publishes to `gh-pages` — never run it; the user deploys.
- `sh ./build-snapshots.sh [<name>=<ref> ...]` builds snapshots into `docs/.vitepress/dist/<name>/`; run it only
  after `docs:build` (which empties the output folder).  Run scripts from Git Bash on Windows.

## Versions and the change log

- Pages always describe the **latest** version only.  Never keep "before/after" content for older versions in the
  current pages.
- Every notable change gets an entry in `docs/changelog.md`, newest first, headed `## YYYY-MM — <title>`, stating the
  packages and the version the change applies from.  Breaking changes start with `**BREAKING**:` and include a
  `| Change | Upgrading |` table.
- Change log headings contain an em dash, so their anchors do too, e.g.
  `/changelog#_2026-12-—-shuttle-pipelines-archived`; confirm an anchor in the built HTML before linking to it.

## Archiving a retired package

When a package is no longer maintained, its documentation moves to `docs/archive/` rather than being deleted or put
in a separate repository:

1. `git mv` the page(s) to `docs/archive/` (keeps history).
2. Add a `::: warning ARCHIVED` block below the heading: last version, replacement, and a link to the change log entry.
3. Add the package to the table in `docs/archive/index.md` and to `docs/archive/sidebar.ts`.
4. Remove it from the nav in `docs/.vitepress/config.mts` and from its section's sidebar, and from taglines/home pages.
5. Point every remaining link at `/archive/<page>`; remove content that recommends using the retired package.
6. Leave a stub at the old path with `search: false` and a `meta` `http-equiv: refresh` to the archived page, so
   external links (e.g. NuGet readmes) keep working.
7. Add a change log entry ("`<Package>` archived") linking to the archived page.

Older upgrade guides (`upgrade-v20.md`, `upgrade-v21.md`) describe old versions and are left as they are.

## Snapshots of previous versions

A snapshot is a frozen build of the whole site at a commit, served from `/<name>/`.  Snapshots are defined only by
`snapshot/<name>` git tags (currently `snapshot/2026.12` → `3443420`, `snapshot/2026.1` → `ec415fb` and
`snapshot/pre-v21` → `9fad470`); never create a separate repository for a previous version, and never copy old
documentation into this repository.

- `build-snapshots.sh` builds each tag in a temporary worktree (`.snapshots/`, ignored) with its own dependencies, using
  `--base /<name>/`, adds a "Documentation for version <name>" notice to every page, and rewrites links to the former
  `https://shuttle.github.io/pendel-<name>/` repositories to `https://pendel.co.za/<name>/`.
- Snapshot commits are never changed to make them build; any fix-up belongs in `build-snapshots.sh`.
- Version menu entries for snapshots go in the `snapshots` list in `config.mts`, linking to `/<name>/` **with
  `target: "_self"`**, since a snapshot is a separate site and client-side routing would give a 404.  They are shown
  in the "Previous versions" group (after a divider) at the bottom of the version menu.  The dev server cannot serve
  snapshots, so the links give a 404 there; test them with `docs:serve` after `build-snapshots.sh`.
- To create a snapshot before a major restructuring: suggest the `git tag snapshot/<name> <commit>` and
  `git push origin snapshot/<name>` commands to the user (do not create or push tags yourself), test with
  `sh ./build-snapshots.sh <name>=<commit>` after `docs:build`, add the menu entry, and add a change log entry.
- When testing with `docs:serve`, restart the server after building snapshots: it does not pick up new folders.
