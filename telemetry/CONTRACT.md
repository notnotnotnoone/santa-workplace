# Telemetry Output Contract (`window.SANTA_TELEMETRY`)

Consume offline in any classic HTML page via:

```html
<script src="../telemetry/dist/telemetry-data.js"></script>
<script>
  const data = window.SANTA_TELEMETRY;
</script>
```

## Global Guarantees
- **No network required:** Classic `<script>` assignment to `window.SANTA_TELEMETRY`. Zero `fetch()`, zero ES modules.
- **No `NaN` or `Infinity`:** Every numeric field is a finite number (`0` when absent).
- **Timestamps:** All timestamps are ISO-8601 UTC strings (`YYYY-MM-DDTHH:mm:ss.sssZ`).
- **Paths:** All file paths are repo-relative POSIX strings (e.g., `core/manifest.js`).
- **Privacy:** Zero raw prompt text, chat content, thinking text, or local filesystem home paths.

---

## Top-Level Schema

### `meta`
| Field | Type | Description |
| --- | --- | --- |
| `schemaVersion` | `string` | Currently `"1.0.0"` |
| `generatedAt` | `string` | ISO-8601 UTC generation timestamp |
| `sprintStart` | `string \| null` | Earliest timestamp across sessions, commits, and GitHub |
| `sprintEnd` | `string \| null` | Latest timestamp across sessions, commits, and GitHub |
| `calendarHours` | `number` | Elapsed wall-clock hours from `sprintStart` to `sprintEnd` |
| `contributorCount` | `number` | Total unique contributors in `credits.contributors` |
| `exportCount` | `number` | Number of `telemetry/exports/*.json` files merged |
| `sourcesIncluded` | `string[]` | e.g. `["claude", "antigravity", "codex", "git", "github"]` |
| `githubIncluded` | `boolean` | `true` if GitHub metadata was fetched |

---

### `scale` (Exhibit 1: The Scale)
| Field | Type | Description |
| --- | --- | --- |
| `totalTokens` | `number` | Sum of all token classes (`input + cacheWrite + cacheRead + output + thinking`) |
| `tokenBreakdown` | `object` | `{ input, cacheWrite, cacheRead, output, thinking }` |
| `equivalentCostUSD` | `number` | Total equivalent public API dollar value |
| `totalAgentComputeHours` | `number` | Sum of all active agent working-turn hours |
| `totalLinesAdded` | `number` | Cumulative lines added in Git history |
| `totalLinesDeleted` | `number` | Cumulative lines deleted in Git history |
| `netSurvivingLines` | `number` | `totalLinesAdded - totalLinesDeleted` |
| `peakSimultaneousAgents` | `number` | Max overlapping active agent working turns |
| `peakSimultaneousAt` | `string \| null` | ISO timestamp when peak concurrency occurred |
| `cadenceHourly` | `Array<object>` | Hourly time-series: `{ hour, tokens, costUSD, actions, activeAgents, commits }` |

---

### `swarm` (Exhibit 2: The Swarm & Model Roster)
| Field | Type | Description |
| --- | --- | --- |
| `computeVsCalendarRatio` | `number` | `totalAgentComputeHours / calendarHours` (0 if `calendarHours === 0`) |
| `modelRoster` | `Array<object>` | Per-model rollup: `{ model, totalTokens, tokenBreakdown, sharePct, costUSD, pricingBasis, sessionCount, computeHours }` |
| `sessions` | `Array<object>` | Deduplicated sessions & subagents: `{ id, source, contributorId, workspaceLabel, title, subagentName, subagentType, isSubagent, parentSessionId, start, end, computeHours, primaryModel, modelsUsed, totalTokens, costUSD, toolCount, workingTurns }` (`title`, `subagentName`, `subagentType` are `string \| null`; `workingTurns` is `Array<[startIso, endIso]>`) |
| `milestones` | `Array<object>` | Timeline milestones: `{ type: "commit" \| "pr_merged", timestamp, contributorId, label, hash?, prNumber?, additions, deletions, filesChanged }` |

---

### `engine` (Exhibit 3: The Autonomous Engine)
| Field | Type | Description |
| --- | --- | --- |
| `totalActions` | `number` | Total categorized tool calls across all sessions |
| `categoryTotals` | `object` | `{ reading, editing, terminal, browser, git, subagent, other }` |
| `filesRead` | `number` | Total file-read / search tool calls |
| `filesEdited` | `number` | Total file-edit / write tool calls |
| `commandsRun` | `number` | Total terminal / shell executions |
| `subagentsSpawned` | `number` | Total subagent invocations + subagent sessions |
| `actionsTimeline` | `Array<object>` | Hourly buckets: `{ hour, total, reading, editing, terminal, browser, git, subagent, other }` |
| `hourlyDistribution24h` | `Array<object>` | 24-element array (`hourUtc: 0..23`): `{ hourUtc, total, reading, editing, terminal, browser, git, subagent, other }` |

---

### `codebase` (Exhibit 4: The Codebase)
| Field | Type | Description |
| --- | --- | --- |
| `evolution` | `Array<object>` | Per-commit progression: `{ timestamp, shortHash, contributorId, added, deleted, cumAdded, cumDeleted, netLines }` |
| `files` | `Array<object>` | Tracked repo files (`HEAD`, excluding `telemetry/`): `{ path, dir, survivingLines, totalAdded, totalDeleted, editCount, churn, dominantModel, modelEdits, lastModified }` |
| `mostRewrittenFile` | `object \| null` | File with highest `churn` (or `editCount` tie-breaker) from `files` |

---

### `credits` (Exhibit 5: The Credits & Per-Person Stats)
| Field | Type | Description |
| --- | --- | --- |
| `contributors` | `Array<object>` | Per-human stats: `{ id, name, commits, prsMerged, linesAdded, linesDeleted, humanWordsTyped, promptWords, githubWords, humanActiveHours, tokens, costUSD, agentComputeHours, sessions, subagents, actions, topModels }` |
| `aiModelRoster` | `Array<object>` | Exact list of AI models used: `{ model, provider, pricingBasis, totalTokens, sharePct, costUSD, computeHours }` |
| `githubSummary` | `object` | `{ prsTotal, prsMerged, issuesTotal, commentsTotal, checkRunsTotal, checkRunsPassed, checkRunsFailed }` |
| `sprintTimeframe` | `object` | `{ start, end, calendarHours }` |
