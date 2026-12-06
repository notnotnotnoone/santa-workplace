import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { resolveContributor } from '../lib/git.mjs';
import { normalizeModel, priceTokens, sumTokens } from '../lib/metrics.mjs';

const roster = JSON.parse(fs.readFileSync(new URL('../roster.json', import.meta.url), 'utf8'));
const pricing = JSON.parse(fs.readFileSync(new URL('../pricing.json', import.meta.url), 'utf8'));

test('every teammate identity resolves to the right person', () => {
  const id = (clue) => resolveContributor(clue, roster).id;
  assert.equal(id({ name: 'Zefa77', email: '350050322+Zefa77@users.noreply.github.com' }), 'gretsky');
  assert.equal(id({ email: 'Gretzky_Smith99@icloud.com' }), 'gretsky');
  assert.equal(id({ name: 'heybroski12', email: 'kheironhero@gmail.com' }), 'kherion');
  assert.equal(id({ email: '365288065+heybroski12@users.noreply.github.com' }), 'kherion');
  assert.equal(id({ login: 'heybroski12' }), 'kherion');
  assert.equal(id({ email: 'EvoCat123@users.noreply.github.com' }), 'jeramy');
  assert.equal(id({ name: 'Daniel', email: 'lidaniel645@gmail.com' }), 'daniel');
  assert.equal(id({ name: 'Someone New', email: 'x@example.com' }), 'someone-new');
});

test('Claude Opus 5.5 pricing reproduces a logged Claude Code cost to the cent', () => {
  // Real cost-state snapshot: outputTokens 39429 of which thinkingTokens 27048; logged $2.2984
  const tokens = { input: 66, cacheWrite: 0, cacheWrite1h: 99551, cacheRead: 3565757, output: 39429 - 27048, thinking: 27048 };
  const { costUSD, pricingBasis } = priceTokens('claude-opus-5-5', tokens, pricing);
  assert.equal(pricingBasis, 'exact');
  assert.ok(Math.abs(costUSD - 2.2984) < 0.001, `got ${costUSD}`);
  assert.equal(sumTokens(tokens), 66 + 99551 + 3565757 + 39429);
});

test('effort suffixes are stripped from Claude ids only', () => {
  assert.equal(normalizeModel('claude-sonnet-5-5-medium'), 'claude-sonnet-5-5');
  assert.equal(normalizeModel('claude-opus-5-5'), 'claude-opus-5-5');
  assert.equal(normalizeModel('gemini-4-hydrogen-tiered-high'), 'gemini-4-hydrogen-tiered-high');
  assert.equal(priceTokens('gemini-4-hydrogen-xhigh', { input: 1e6 }, pricing).pricingBasis, 'family-tier');
});
