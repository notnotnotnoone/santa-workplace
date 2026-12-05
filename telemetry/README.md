# Project Telemetry Harvester (`telemetry/`)

A standalone, zero-dependency, strictly read-only telemetry harvester for **Santa's Workplace** (`santa-workplace`). It retroactively aggregates multi-agent hackathon metrics across **Claude Code**, **Google Antigravity**, **OpenAI Codex**, **Git history**, and **GitHub metadata**, strips all raw text/PII, and emits a single offline-ready JS payload (`telemetry/dist/telemetry-data.js`) for the companion showcase webpage.

Because this folder is completely self-contained, removing it before competition submission is a single command:

```sh
rm -rf telemetry
```

---

## Requirements

- **Node.js 22+** (uses built-in `node:sqlite` for read-only Antigravity database inspection)
- **Git** (`git log`, `git ls-files`)
- **GitHub CLI (`gh`)** (optional — if not installed or unauthenticated, pass `--no-github` or it will degrade gracefully)

Zero `npm install` dependencies are required.

---

## Teammate Workflow

1. **Harvest your local agent logs (interactive CLI):**
   - **Windows:** `telemetry\run` (or double-click `telemetry\run.cmd`)
   - **macOS / Linux:** `./telemetry/run.sh`
   - **Cross-platform npm:** `npm --prefix telemetry start`
   - Auto-detects your contributor identity from `git config` and `telemetry/roster.json`.
   - Discovers matching Claude Code (`~/.claude/projects/*`), Google Antigravity (`~/.gemini/antigravity`), and OpenAI Codex (`~/.codex`) workspaces, plus any other workspaces if you cloned into a custom folder name.
   - Displays detailed tables of workspaces and individual conversations (models, token classes, estimated USD, active compute time, tool actions, subagents, human words) for you to review and toggle.
   - Remembers your include/exclude decisions in `telemetry/.local-prefs.json` (gitignored) so future re-runs only prompt for new items.
   - Strips all raw prompt text, chat contents, thinking text, and absolute home paths, then writes your single idempotent export: `telemetry/exports/<handle>.json`.

2. **Commit your export:**
   ```sh
   git add telemetry/exports/<handle>.json
   git commit -m "Telemetry: update <handle> export"
   ```

3. **Merge all teammate exports + Git + GitHub into the offline payload:**
   ```sh
   npm --prefix telemetry run merge
   ```
   - Deduplicates sessions across all `telemetry/exports/*.json` files.
   - Scrapes `git log` and `gh` PR/issue/check metadata.
   - Validates zero `NaN`, zero `Infinity`, and zero home-directory leaks.
   - Writes `telemetry/dist/telemetry-data.js` (`window.SANTA_TELEMETRY = ...;`) and `telemetry/dist/telemetry-data.json`.

---

## CLI Flags

### `node telemetry/harvest.mjs`
- `--yes` / `-y`: Accept auto-detected author, auto-matched workspaces, and all new/included conversations without interactive prompts.
- `--author <id>`: Override contributor ID (e.g., `--author daniel`).
- `--merge`: Automatically run `merge.mjs` after harvesting without asking.
- `--no-merge`: Skip running `merge.mjs` after harvesting.
- `--no-github`: Passed through to `merge.mjs` if merging.

### `node telemetry/merge.mjs`
- `--no-github`: Skip `gh` CLI calls (offline mode).
- `--all-branches`: Include all git branches (`git log --all`) instead of `HEAD` only.

---

## Privacy Guarantee

- **Strictly read-only:** Never modifies Claude Code or Antigravity files; opens SQLite with `{ readOnly: true }`.
- **Zero raw text:** Prompt text, assistant responses, thinking traces, tool outputs, and GitHub comment bodies are counted locally (e.g., word counts) and immediately discarded.
- **Zero home-path leaks:** Only repo-relative POSIX paths (e.g., `core/manifest.js`) are recorded; paths outside the repository are dropped.
