/* Headline stats for the auditorium. Every number is computed from the merged data and
 * carries a `basis` sentence that says exactly how, so anyone can check it. */
import { num } from './metrics.mjs';

// Fixed reference constants (stated in each basis line so nothing is hidden).
export const CONSTANTS = {
  harryPotterSeriesTokens: 1_440_000, // all 7 books, ~1.08M words at ~0.75 words per token
  wordsPerToken: 0.75,
  readingWordsPerMinute: 250, // typical adult silent reading speed
  linesPerPrintedPage: 50,
  pagesPerTextbook: 1000, // a thick AP textbook
  textbookThicknessCm: 5,
};

const MS_5MIN = 5 * 60_000;

/** Largest token burn in any 60-minute window, from 5-minute buckets ({iso: {tokens, costUSD}}). */
export function peakWindow(buckets, windowMs = 60 * 60_000) {
  const keys = Object.keys(buckets).map((k) => Date.parse(k)).filter(Number.isFinite).sort((a, b) => a - b);
  let best = { tokens: 0, costUSD: 0, start: null };
  let j = 0;
  let tok = 0;
  let cost = 0;
  for (let i = 0; i < keys.length; i++) {
    const b = buckets[new Date(keys[i]).toISOString()];
    tok += num(b.tokens);
    cost += num(b.costUSD);
    while (keys[i] - keys[j] >= windowMs) {
      const old = buckets[new Date(keys[j]).toISOString()];
      tok -= num(old.tokens);
      cost -= num(old.costUSD);
      j++;
    }
    if (tok > best.tokens) best = { tokens: tok, costUSD: cost, start: new Date(keys[j]).toISOString() };
  }
  return best;
}

/** Spread a session's tokens/cost into 5-minute buckets. */
export function sessionBuckets(s) {
  if (s.includedInParent) return {};
  if (s.tokenBuckets && Object.keys(s.tokenBuckets).length) return s.tokenBuckets;
  // Older files have no buckets: spread over the working turns by time (or the start).
  const out = {};
  const add = (ms, tokens, cost) => {
    const k = new Date(Math.floor(ms / MS_5MIN) * MS_5MIN).toISOString();
    const b = out[k] || (out[k] = { tokens: 0, costUSD: 0 });
    b.tokens += tokens;
    b.costUSD += cost;
  };
  const turns = (s.workingTurns || []).map(([a, b]) => [Date.parse(a), Date.parse(b)]).filter(([a, b]) => Number.isFinite(a) && b > a);
  const totalMs = turns.reduce((acc, [a, b]) => acc + (b - a), 0);
  if (totalMs <= 0) {
    const t = Date.parse(s.start || s.end);
    if (Number.isFinite(t)) add(t, num(s.totalTokens), num(s.costUSD));
    return out;
  }
  for (const [a, b] of turns) {
    for (let t = Math.floor(a / MS_5MIN) * MS_5MIN; t < b; t += MS_5MIN) {
      const overlap = Math.min(b, t + MS_5MIN) - Math.max(a, t);
      if (overlap <= 0) continue;
      const share = overlap / totalMs;
      add(t, num(s.totalTokens) * share, num(s.costUSD) * share);
    }
  }
  return out;
}

const ratio = (a, b) => (num(b) > 0 ? num(a) / num(b) : 0);

export function computeHighlights({ tokenBreakdown, totalTokens, costUSD, agentComputeHours, buckets, sessions, contributors, git, modelRoster, fileModelEdits, peak }) {
  const C = CONSTANTS;
  const written = num(tokenBreakdown.output) + num(tokenBreakdown.thinking);
  const humanWords = contributors.reduce((a, p) => a + num(p.humanWordsTyped), 0);
  const humanHours = contributors.reduce((a, p) => a + num(p.humanActiveHours), 0);
  const gross = num(git.totalLinesAdded);
  const surviving = num(git.survivingLines);

  let longest = null;
  for (const s of sessions) {
    for (const r of s.autonomousRuns || []) {
      if (!longest || r.minutes > longest.minutes) longest = { ...r, contributorId: s.contributorId, source: s.source, model: s.primaryModel };
    }
  }

  const burn = peakWindow(buckets);
  const inputSide = num(tokenBreakdown.input) + num(tokenBreakdown.cacheRead) + num(tokenBreakdown.cacheWrite) + num(tokenBreakdown.cacheWrite1h);
  const battle = [...git.files].filter((f) => f.survivingLines > 0).sort((a, b) => b.editCount - a.editCount || b.churn - a.churn)[0] || null;

  const mvpRows = modelRoster.map((m) => {
    let fileEdits = 0;
    for (const byModel of fileModelEdits.values()) fileEdits += num(byModel[m.model]);
    return { model: m.model, provider: m.provider, tokens: m.totalTokens, costUSD: m.costUSD, computeHours: m.computeHours, fileEdits };
  }).sort((a, b) => b.fileEdits - a.fileEdits || b.tokens - a.tokens);

  const readingMinutes = (totalTokens * C.wordsPerToken) / C.readingWordsPerMinute;
  const pages = gross / C.linesPerPrintedPage;
  const books = pages / C.pagesPerTextbook;

  return {
    constants: C,
    harryPotter: {
      seriesRead: num(totalTokens / C.harryPotterSeriesTokens),
      seriesWritten: num(written / C.harryPotterSeriesTokens),
      basis: `All tokens the AI processed ÷ ${C.harryPotterSeriesTokens.toLocaleString('en-US')} tokens (all 7 Harry Potter books). "Written" uses only AI output + thinking tokens.`,
    },
    readingYears: {
      value: num(readingMinutes / (60 * 24 * 365)),
      basis: `Tokens × ${C.wordsPerToken} words per token, read nonstop 24/7 at ${C.readingWordsPerMinute} words per minute.`,
    },
    textbookStack: {
      pages: num(pages),
      textbooks: num(books),
      heightCm: num(books * C.textbookThicknessCm),
      basis: `Gross lines written ÷ ${C.linesPerPrintedPage} lines per printed page; ${C.pagesPerTextbook} pages and ${C.textbookThicknessCm} cm per AP-size textbook.`,
    },
    equivalentApiValueUSD: {
      value: num(costUSD),
      basis: 'What the same usage would cost at public API list prices. Claude Code costs are the tool\'s own logged figures; others are priced from official rate cards (estimates are labelled per model).',
    },
    longestAutonomousRun: longest
      ? { ...longest, minutes: num(longest.minutes), basis: 'One human prompt → the agent kept working with no human input. Minutes count active work only (pauses over 10 minutes are not counted); tool calls include its helper agents.' }
      : null,
    peak60MinBurn: { tokens: num(burn.tokens), costUSD: num(burn.costUSD), start: burn.start, basis: 'Most tokens processed in any 60-minute window across the whole team, from 5-minute buckets.' },
    peakSimultaneousSwarm: { agents: num(peak.peak), at: peak.peakAt, basis: 'Most agent working turns overlapping at one instant (main agents + helper agents, all teammates).' },
    humanToAiLeverage: {
      value: num(ratio(agentComputeHours, humanHours)),
      agentHours: num(agentComputeHours),
      humanHours: num(humanHours),
      basis: 'Active AI working hours ÷ active human hours (prompts, commits and GitHub activity merged into bursts). Sleep counts for neither.',
    },
    directorLeverage: {
      humanWordsTyped: humanWords,
      aiTokensWrittenPerHumanWord: num(ratio(written, humanWords)),
      linesPerHumanWord: num(ratio(gross, humanWords)),
      basis: 'Words people actually typed into the agents (no pasted text, no AI-to-AI instructions) vs. AI output tokens and gross lines written.',
    },
    cacheHitRate: {
      value: num(ratio(tokenBreakdown.cacheRead, inputSide)),
      basis: 'Share of all input tokens served from the prompt cache instead of being reprocessed.',
    },
    linesForged: {
      gross,
      deleted: num(git.totalLinesDeleted),
      surviving,
      rewriteRatio: num(ratio(gross, surviving)),
      commits: git.commits.length,
      basis: 'Every line added across all unique commits (pull-request commits recovered from GitHub, squash copies dropped) vs. lines in main today. Generated data, vendored libraries and the tracker itself are left out.',
    },
    mostBattleTestedFile: battle
      ? { path: battle.path, commits: battle.editCount, churn: battle.churn, survivingLines: battle.survivingLines, basis: 'The file on main touched by the most commits.' }
      : null,
    modelMvp: {
      mvp: mvpRows[0] || null,
      roster: mvpRows,
      basis: 'MVP = the model credited with the most file edits; tokens, cost and hours shown for every model.',
    },
  };
}
