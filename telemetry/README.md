# Sprint Telemetry Tracker (`telemetry/`)

A zero-dependency, strictly read-only tracker that turns the team's real AI and Git history into the
data behind the **Workshop Telemetry** app. Every number is honest and checkable: no double counting,
official prices, and each headline stat carries a plain-English `basis` that says how it was worked out.

## One command

| Computer | Run this from the repo root |
| --- | --- |
| Windows | `telemetry\run` (or double-click `telemetry\run.cmd`) |
| macOS / Linux | `./telemetry/run.sh` |
| Anywhere | `npm --prefix telemetry start` |

It does everything in one shot:

1. **Works out who you are** from `git config` + `telemetry/roster.json` (email, GitHub noreply address, login or name).
2. **Reads your local AI logs** (read-only): Claude Code (`~/.claude/projects`), Antigravity (`~/.gemini/antigravity`),
   Codex (`~/.codex`). Chats opened without a project folder are found by the repo paths they mention.
3. **Writes your stats** to `apps/sprint-telemetry/data/<you>/stats.json` (no prompt text, no chat contents, no home paths).
4. **Merges everyone** (all `data/*/stats.json`) with the real commit history and GitHub, and
5. **Updates `apps/sprint-telemetry/telemetry-data.js`**: refresh `index.html` and the app shows it.

Then commit the two files it names at the end. `--yes` skips the questions, `--no-merge` stops after step 3,
`--no-github` works offline. `npm --prefix telemetry run merge` re-merges without reading logs.

## Team

| Folder | Person | GitHub |
| --- | --- | --- |
| `data/daniel/` | Daniel | `notnotnotnoone` |
| `data/jeramy/` | Jeremy | `EvoCat123` |
| `data/gretsky/` | Gretsky | `Zefa77` |
| `data/kherion/` | Kherion | `heybroski12` |

A stats file moved from the old `telemetry/exports/` is marked `needsRerun` (with reasons) until that person
runs the command again. The merge summary table shows who still needs to.

## How things are counted

- **Claude Code:** a session's last `cost-state` already includes all its helper agents, so helpers are listed
  but marked `includedInParent` and never added again. Sessions with no `cost-state` are priced per request.
- **Thinking** is already inside output for every tool; it is split out, never added on top.
- **Antigravity:** steps with no model tag keep their tokens (they inherit the chat's model).
- **Codex:** cached input is inside input and reasoning inside output; both are split, not summed.
- **Prices:** `pricing.json`. Claude rates are the official list prices (they match Claude Code's logged cost to
  the cent). Others are published-family estimates, labelled `family-tier`.
- **Human words** are only words typed into the agents: no pasted text, no app-added messages, nothing an agent
  wrote to another agent. GitHub text is reported separately (`githubWords`).
- **Commits:** every pull request's original commits are fetched from GitHub into a hidden `refs/telemetry/*`
  namespace (nobody's branches change). Squash copies on `main` are dropped when the originals are present.
- **Lines:** generated data, `vendor/`, `package-lock.json` and this folder are left out of every line count.
- **Timeline:** tokens land in the 5-minute slots they were burned in, not dumped at the end of a session.

## Tests

```sh
npm --prefix telemetry test
```

See [CONTRACT.md](CONTRACT.md) for the payload and [CONTEXT.md](CONTEXT.md) for the glossary.
