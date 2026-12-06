# Telemetry Domain Glossary

**Working Turn**:
One continuous period of active agent execution, starting at a user prompt or wakeup and ending when the agent stops speaking and returns to idle/waiting. Excludes time spent waiting for human input.

**Active Agent Compute Hours**:
The sum of durations of all **Working Turns** across all top-level sessions and subagents. Parallel agents stack linearly (e.g., 4 agents working concurrently for 1 hour = 4 Active Agent Compute Hours).

**Human Active Hours**:
The non-overlapping union duration of a human contributor's activity bursts (prompts, commits, and GitHub actions merged within a 15-minute gap). Parallel agents do not multiply human hours.

**Peak Simultaneous Agents**:
The maximum number of **Working Turns** overlapping at any single point in time during the sprint.

**Contributor Export**:
A single, idempotently updated, privacy-stripped JSON file (`apps/sprint-telemetry/data/<id>/stats.json`) containing one teammate's confirmed local Claude Code, Antigravity and Codex session metrics.

**Unified Payload**:
The merged, deduplicated offline dataset (`apps/sprint-telemetry/telemetry-data.js`) combining all **Contributor Exports**, Git history, and GitHub metadata into `window.SANTA_TELEMETRY`.

**Dominant Model**:
The AI model with the highest count of attributed file-edit/write tool calls on a given repository file, or `"unattributed"` if no logged agent edits touched that file.

**Equivalent API Cost**:
The estimated public API dollar value of token usage. Uses logged `costUSD` directly when provided by the tool (e.g., Claude Code `cost-state`), or calculates from `telemetry/pricing.json` (`"exact"` or `"family-tier"`).

**Included In Parent**:
A helper-agent session whose tokens and cost are already inside its parent's logged total (Claude Code `cost-state`). It is listed for the timeline but never added to totals.

**Hands-Off Run**:
Everything an agent did between one human prompt and the next. Its minutes count active work only (pauses over 10 minutes are left out).

**Gross Lines Written**:
Lines added across every unique commit, including pull-request commits recovered from GitHub, with squash copies dropped and generated/vendored files left out.
