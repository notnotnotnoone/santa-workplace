import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { classifyUserLine, linkClaudeFamily, parseClaudeJsonl } from '../lib/claude.mjs';

const pricing = JSON.parse(fs.readFileSync(new URL('../pricing.json', import.meta.url), 'utf8'));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-fixture-'));
const T0 = Date.parse('2026-12-05T10:00:00Z');
const at = (min) => new Date(T0 + min * 60_000).toISOString();
const write = (name, rows) => {
  const f = path.join(dir, name);
  fs.writeFileSync(f, rows.map((r) => JSON.stringify(r)).join('\n'));
  return f;
};
const user = (min, content, extra = {}) => ({ type: 'user', sessionId: 'P1', timestamp: at(min), message: { role: 'user', content }, ...extra });
const asst = (min, req, usage, content = []) => ({ type: 'assistant', sessionId: 'P1', timestamp: at(min), requestId: req, message: { model: 'claude-opus-5-5', usage, content } });
const usage = { input_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 1000, output_tokens: 100 };
const opts = { workspaceLabel: 'santa-workplace', pricing, repoMarkers: ['santa-workplace'] };

const parentRows = [
  user(0, 'please fix the tracker now'),
  asst(1, 'r1', usage, [{ type: 'tool_use', id: 't1', name: 'Agent', input: {} }]),
  user(4, [{ type: 'tool_result', tool_use_id: 't1', content: 'ok' }]),
  asst(7, 'r2', usage, [{ type: 'tool_use', id: 't2', name: 'Edit', input: { file_path: '/x/santa-workplace/core/a.js' } }]),
  user(8, '<system-reminder>be nice</system-reminder>'),
  user(9, 'ok  <pasted_content id="1">twenty pasted words would go here and here</pasted_content id="1">'),
  asst(10, 'r3', usage),
];
const costState = (cost, out, think) => ({
  type: 'cost-state', modelUsage: { 'claude-opus-5-5': { inputTokens: 50, outputTokens: out, thinkingTokens: think, cacheReadInputTokens: 9000, cacheCreationInputTokens: 300, cacheCreationEphemeral5mInputTokens: 100, cacheCreationEphemeral1hInputTokens: 200, costUSD: cost } }, hasUnknownModelCost: false,
});
const subRows = [
  { type: 'user', timestamp: at(1.5), message: { role: 'user', content: 'Orchestrator instructions with many many words in them' } },
  { type: 'assistant', timestamp: at(2), requestId: 's1', message: { model: 'claude-opus-5-5', usage, content: [] } },
];

test('logged parent: cost-state is the truth, subagent is kept but not counted again', () => {
  const pf = write('P1.jsonl', [...parentRows, costState(1.0, 400, 100), costState(2.5, 900, 300)]);
  const sf = write('agent-abc.jsonl', subRows);
  const parent = parseClaudeJsonl(pf, { ...opts, isSubagent: false, parentSessionId: null });
  const sub = parseClaudeJsonl(sf, { ...opts, isSubagent: true, parentSessionId: parent.id });
  linkClaudeFamily(parent, [sub], pricing);
  assert.equal(parent.costUSD, 2.5, 'last cumulative cost-state wins');
  assert.deepEqual(parent.models['claude-opus-5-5'].tokens, { input: 50, cacheWrite: 100, cacheWrite1h: 200, cacheRead: 9000, output: 600, thinking: 300 });
  assert.equal(sub.includedInParent, true);
  assert.equal(sub.id, 'P1:sub:agent-abc');
  assert.equal(sub.humanWordsTyped, 0, 'orchestrator prompt is not human typing');
  const bucketTokens = Object.values(parent.tokenBuckets).reduce((a, b) => a + b.tokens, 0);
  assert.ok(Math.abs(bucketTokens - parent.totalTokens) <= 2, 'buckets add up to the logged total');
});

test('unlogged parent: parent and subagent are both counted from their requests', () => {
  const pf = write('P2.jsonl', parentRows);
  const sf = write('agent-def.jsonl', subRows);
  const parent = parseClaudeJsonl(pf, { ...opts, isSubagent: false, parentSessionId: null });
  const sub = parseClaudeJsonl(sf, { ...opts, isSubagent: true, parentSessionId: parent.id });
  linkClaudeFamily(parent, [sub], pricing);
  assert.equal(sub.includedInParent, false);
  assert.equal(parent.totalTokens, 3 * 1110);
  assert.equal(parent.models['claude-opus-5-5'].pricingBasis, 'exact');
});

test('human words: typed only, never tool results, reminders or pasted text', () => {
  const parent = parseClaudeJsonl(write('P3.jsonl', parentRows), { ...opts, isSubagent: false, parentSessionId: null });
  assert.equal(parent.humanWordsTyped, 5 + 1);
  assert.equal(parent.pastedWords, 8);
  assert.equal(classifyUserLine(user(0, [{ type: 'tool_result', content: 'x' }])).kind, 'tool-result');
  assert.equal(classifyUserLine(user(0, 'hi', { isMeta: true })).kind, 'injected');
  assert.equal(classifyUserLine(user(0, 'hi', { origin: { kind: 'task-notification' } })).kind, 'injected');
});

test('tool time stays inside one working turn; spawn and edits are counted', () => {
  const parent = parseClaudeJsonl(write('P4.jsonl', parentRows.slice(0, 4)), { ...opts, isSubagent: false, parentSessionId: null });
  assert.equal(parent.workingTurns.length, 1);
  assert.ok(Math.abs(parent.computeHours * 60 - 7) < 1e-9);
  assert.equal(parent.spawnCalls, 1);
  assert.deepEqual(parent.autonomousRuns[0], { start: at(0), minutes: 7, toolCalls: 2, filesEdited: 1 });
  assert.equal(JSON.stringify(parent).includes('_events'), false, 'working data never written');
});

test('spend after the last cost-state (a live session) is added on top, never dropped', () => {
  const rows = [...parentRows.slice(0, 2), costState(2.5, 900, 300), ...parentRows.slice(2)];
  const parent = parseClaudeJsonl(write('P5.jsonl', rows), { ...opts, isSubagent: false, parentSessionId: null });
  const late = parseClaudeJsonl(write('agent-late.jsonl', [
    { type: 'user', timestamp: at(20), message: { role: 'user', content: 'late helper task' } },
    { type: 'assistant', timestamp: at(21), requestId: 'late1', message: { model: 'claude-opus-5-5', usage, content: [] } },
  ]), { ...opts, isSubagent: true, parentSessionId: parent.id });
  linkClaudeFamily(parent, [late], pricing);
  // cost-state (2.5) + parent requests r2, r3 + late helper request, each 1110 tokens at list price
  const perRequest = (10 * 4 + 1000 * 0.2 + 100 * 20) / 1e6;
  assert.ok(Math.abs(parent.costUSD - (2.5 + 3 * perRequest)) < 1e-9, `got ${parent.costUSD}`);
  assert.equal(parent.totalTokens, 50 + 300 + 9000 + 900 + 3 * 1110);
  assert.equal(late.includedInParent, true);
});
