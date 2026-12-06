import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseAntigravityTranscript, transcriptMentionsRepo, typedWordsFromUserInput } from '../lib/antigravity.mjs';

const pricing = JSON.parse(fs.readFileSync(new URL('../pricing.json', import.meta.url), 'utf8'));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-fixture-'));
const rows = [
  { step_index: 0, type: 'USER_INPUT', created_at: '2026-12-05T00:00:00Z', content: '<USER_REQUEST>\nbuild the globe please\n</USER_REQUEST>\n<ADDITIONAL_METADATA>The current local time is: now.</ADDITIONAL_METADATA>' },
  { step_index: 1, type: 'PLANNER_RESPONSE', created_at: '2026-12-05T00:01:00Z', model: 'gemini-4-neon-high', input_tokens: 100, cache_read_tokens: 1000, output_tokens: 50, thinking: 'x'.repeat(4000),
    tool_calls: [{ name: 'write_to_file', args: { TargetFile: '"/u/santa-workplace/apps/globe/app.js"' } }] },
  { step_index: 2, type: 'PLANNER_RESPONSE', created_at: '2026-12-05T00:02:00Z', input_tokens: 200, cache_read_tokens: 2000, output_tokens: 60 },
  { step_index: 2, type: 'PLANNER_RESPONSE', created_at: '2026-12-05T00:02:00Z', input_tokens: 200, cache_read_tokens: 2000, output_tokens: 60 },
];
const file = path.join(dir, 'transcript.jsonl');
fs.writeFileSync(file, rows.map((r) => JSON.stringify(r)).join('\n'));

test('untagged steps keep their tokens under the chat model; thinking is never added', () => {
  const s = parseAntigravityTranscript(file, { sessionId: 'c1', workspaceLabel: 'w', isSubagent: false, parentSessionId: null, pricing, repoMarkers: ['santa-workplace'] });
  assert.deepEqual(Object.keys(s.models), ['gemini-4-neon-high']);
  assert.equal(s.totalTokens, 100 + 1000 + 50 + 200 + 2000 + 60);
  assert.equal(s.models['gemini-4-neon-high'].tokens.thinking, 0);
  assert.equal(s.untaggedSteps, 1);
  assert.equal(s.humanWordsTyped, 4);
  assert.deepEqual(Object.keys(s.fileEdits), ['apps/globe/app.js']);
});

test('only text inside USER_REQUEST counts as typed', () => {
  assert.equal(typedWordsFromUserInput('<USER_SETTINGS_CHANGE>model changed</USER_SETTINGS_CHANGE>'), 0);
  assert.equal(typedWordsFromUserInput('plain words here'), 3);
});

test('chats without a workspace are found by the repo paths they mention', () => {
  assert.equal(transcriptMentionsRepo(file, ['santa-workplace']), true);
  assert.equal(transcriptMentionsRepo(file, ['other-repo']), false);
});
