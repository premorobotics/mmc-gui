# Contributing to mmc-gui

Thanks for your interest in improving mmc-gui. This guide explains how to set up the project, how changes
are expected to look, and how they get merged.

For what the app does and how the code is organized, read the [README](README.md) first, especially
[Project structure](README.md#project-structure).

## Reporting bugs

Open an issue with the **Bug Report** template. Include the app version (ⓘ button at the top right), your
OS, the steps to reproduce, and what you expected compared with what happened. For Log Viewer problems, a
small CSV file that shows the issue helps a lot.

For feature ideas or larger changes, open an issue to discuss them before writing code.

## Development setup

The toolchain versions are pinned so that everyone, including CI, builds with the same tools:

| Tool    | Version | Pinned in                                |
| ------- | ------- | ---------------------------------------- |
| Node.js | 24      | `.nvmrc`, `devEngines` in `package.json` |
| pnpm    | 12.3.3  | `packageManager` in `package.json`       |
| Rust    | 1.98.0  | `.github/workflows/test.yml`             |

pnpm refuses to run on another Node major version. A version manager that reads `.nvmrc`, such as
[fnm](https://github.com/Schniz/fnm) with `--use-on-cd`, switches Node for you.

You also need the [Tauri 2 prerequisites](https://tauri.app/start/prerequisites/) and the
[GitHub CLI](https://cli.github.com/) (`gh auth login`), which downloads the
[mmc-api](https://github.com/pmotionf/mmc-api) Protobuf definitions.

```sh
pnpm i            # Install dependencies
pnpm tauri dev    # Generate code (Panda CSS, mmc-api) and start the app
```

See [Development](README.md#development) in the README for the individual generation steps and build
commands.

> Do not commit generated code. `src/proto/` and `src-tauri/generated/` are produced by the scripts and
> are ignored by git.

## Making a change

1. Branch from `main`. Name the branch in `snake_case` after what it changes, and add the issue number when
   there is one: `fix_tab_style`, `refactor_websocket`.
2. Keep each branch to one topic. A refactor and a feature are easier to review as separate pull requests.
3. Run the checks below before you push.
4. Open a pull request against `main`.

### Checks

CI runs all of these on Linux and Windows. Running them locally first saves a round trip.

```sh
pnpm fmt          # Format with Prettier (use pnpm fmt-check to only check)
pnpm check        # ESLint + TypeScript type check
pnpm test         # Vitest
```

If you changed anything in `src-tauri/`, run these from that folder:

```sh
cargo fmt --check
cargo clippy --no-deps -- -W clippy::pedantic
cargo test
```

### Dependencies

Install packages with `pnpm add` so that `pnpm-lock.yaml` is updated, and commit the lockfile together with
`package.json`. CI installs with `--frozen-lockfile` and fails when the two do not match. Do not change the
Node or pnpm version in a feature branch; do that in its own pull request, and update `.nvmrc`,
`package.json` and both workflow files together.

## Code conventions

- **Formatting** is Prettier's job (`.prettierrc.json`). Do not format by hand or argue style in review.
- **Where code goes**: pages in `src/pages/`, page-specific logic in `src/features/<page>/`, shared UI in
  `src/components/`, pure helpers in `src/utils/`. If a new file does not fit, ask in the pull request
  rather than inventing a new top-level folder.
- **File and folder names** in `src/` are kebab-case, whatever the file contains: `file-handler.ts`,
  `log-viewer-tab-page-content.tsx`, `plot-scale/create-plot-scale.ts`. Name a file after the main thing it
  exports (`create-plot-scale.ts` exports `createPlotScale`, `legend-list.tsx` exports `LegendList`).
  `pnpm check` fails on any other style. One style everywhere also avoids case-only renames, which break
  on the case-insensitive file systems of Windows and macOS.
- **Tests** sit next to the file they test as `<name>.test.ts`, for example `src/utils/plot-calculation.ts`
  and `src/utils/plot-calculation.test.ts`. Add tests for calculations, parsing and other logic that does
  not need a running server. Bug fixes should come with a test that fails without the fix when that is
  practical.
- **Write for the next reader.** Prefer clear names and small, single-purpose functions over comments that
  explain clever code. Remove dead code and unused parameters instead of leaving them behind.

## Commit messages

Use `<type>: <Summary>`, with the summary in the imperative mood and starting with a capital letter:

```
fix: Remove conflicted plot destroy event
feat: Nested splitter
refactor: Separate tool box and tool bar component
```

| Type       | Use for                                                       |
| ---------- | ------------------------------------------------------------- |
| `feat`     | A new user-facing feature                                     |
| `fix`      | A bug fix or a small correction                               |
| `refactor` | A code change that does not change behavior                   |
| `style`    | Visual or CSS changes only                                    |
| `docs`     | README, CONTRIBUTING and other documentation                  |
| `deps`     | Adding, removing or upgrading dependencies                    |
| `ci`       | GitHub Actions workflows                                      |
| `scm`      | Repository and tooling setup (version pinning, configs, etc.) |

Keep each commit focused on one change, since pull requests are merged without squashing and every commit
stays in the history of `main`.

## Pull requests

- Describe **what** changed and **why**. Link the issue (`Closes #123`) when there is one.
- For UI changes, attach a screenshot or short recording.
- Say how you tested it, for example "connected to a test server and moved a carrier" or "opened
  `sample.csv` and zoomed both axes".
- CI must pass on both Linux and Windows before merging. Pull requests from first-time contributors may
  need a maintainer to approve the CI run.
- Address review comments with new commits; clean up the history before the merge if a maintainer asks.

## Releases

Releases are handled by maintainers. Merging to `main` with a new `version` in `src-tauri/Cargo.toml`
makes CI create a GitHub Release with the Linux and Windows installers. Do not bump the version in a
feature pull request.
